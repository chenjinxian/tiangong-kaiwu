# AG1-B0-SKETCH：草图 v2 Schema 与迁移设计（OWNER APPROVED 2026-12-06；原 DRAFT / PENDING OWNER）

> 状态：**OWNER APPROVED 2026-12-06（B0-OD-01：SKETCH B0 schema/迁移设计）；原
> DRAFT / PENDING OWNER（2026-12-06）保留为历史**。本文是 B0-SKETCH 的实现级
> schema/迁移设计；批准不等于独立 ARB/Security/Legal、格式冻结、实现授权、
> release/Gate 证据。B1 产品代码仍受 X-05/X-11/S-4/AT-12/NR-008/009/010/conic、
> 私有仓 schema/迁移评审与 paired release 约束。
> 依据：`AIRR-AG1-SKETCH-2026-12-06.md`（Owner approved 2026-12-06，OD-05）与
> `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`（Owner approved
> 2026-12-06，OD-01；作为 ADR-MAP-05 实现级附录）；ADR-MAP-05/03/04/06/02/01；
> `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`；
> `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`；
> `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` §3.4/§5.1；
> `AG1-CONTRACT-HARDENING-2026-12-06.md`（CH-S1/S2/S3/CC1/Q1 作为附件）；
> `AG1-HARNESS-FINDINGS-2026-12-06.md` §2。
> 日期：2026-12-06
> 任务：B0-SKETCH（B0 跨域准备；只写 docs/方案，不写产品/native 代码）。
> **批准边界**：AIRR SKETCH 与 ADR-MAP-15 的 Owner 批准**不等于**本文的
> schema/迁移设计、native、许可或实现已批准。本文仍需 Owner 批准，并受私有仓
> schema/迁移评审、X-05/X-11 处置、X-08 许可、S-4/AT-12 数值、NR-008/009/010 与
> conic 裁决等独立实施门约束。**（2026-12-06 更新：本文 B0 schema/迁移设计已获
> Owner 批准（B0-OD-01）；上述独立实施门仍未关闭，B1 实现未开始。2026-12-07：
> B1 shared 契约第一切片已实现（shared-only；见 §7.1）；同日 B1 backend 服务层
> 第一切片已实现（私有 MS、StandaloneDb-only、无 v2 持久化；见 §7.4）；M3 草图
> BIS 数据迁移切片已实现（私有 MS、StandaloneDb-only、显式 sketchV2；见 §7.6）；
> 产品写路径/solver/native/RPC/真栈仍未开始。2026-12-07 DOCS-FINAL3：M3 修正
> （distance/>2 coincident unresolved、constraint local-int 映射、
> PartStudioMigration 旧 writer fail-closed）。2026-12-07 DOCS-X31 决策收口：
> pre-M3 1.0.4 兼容定为 **recreate-only**（不构建 repair；§7.8）、直接服务
> 原子性登记为 **X-32 accepted residual**（仅支持 CLI/staged；§7.8）；§7.7 保留
> DOCS-FINAL3 历史时点。）**
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
> 无 release。** 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。
>
> **公共仓边界**：本文只使用公开、脱敏事实；不包含私有源码路径、密钥、native 构建
> 证据或客户数据。私有 backend 的字段级/进程级实现只做类别级引用，最终 schema 类名/
> 字段名/索引/脚本必须在私有仓另行评审并回填受控证据指针。

> **Owner 批准记录（2026-12-06，chenjinxian）**
>
> - **B0-OD-01：批准** —— 本文作为 SKETCH B0 实现级 schema/迁移设计
>   （`SketchDefinitionV2` 形状、`designHash` 范围、错误码集合、迁移/dual-read/
>   回滚与测试计划）。
> - **AIRR-SKETCH §0.4 修订：生效** —— AIRR SKETCH 按 ADR-MAP-15 §0.4 的实施前
>   文档修订已完成并生效；本批准以该修订为前置。
> - **仍为 B1 实施门（未批准/未完成）**：X-05（A8/A10 在关闭前不得 PASS；需可逆
>   op 或正式 HITL+审计）、X-11（关闭或书面续期）、S-4/AT-12 数值（未给数值前
>   AT-12 记 Not Runnable/No Pass）、NR-008/009/010 与 conic 裁决、私有仓
>   schema/迁移评审、FeatureOp envelope（AG4/WP-10）、B-15-02/09/10/12/13 等。
>
> **批准边界**：owner-acting；不替代独立 ARB/Security/Legal、不是格式冻结/实现完成/
> release/Gate；许可项（含 libslvs/X-08）仍 blocked；本地 commit 未授权；contract
> bundle 仍 dirty（`--mode release` 仍被拒）。本批准不启动 B1 产品写路径。
> **2026-12-07 DOCS-CLEAN 更新（历史时点）**：clean commit `728ae63aab` 已创建
> （未 push/未 release）；bundle 已在该 commit 上重生成 `a59829b6…`（clean，
> ci/release PASS）；当前 clean bundle 见 `AG1-PHASE-B-STATUS`（source `0e04e95d…`、
> bundle `15c234d9…`；2026-12-07 DOCS-FINAL2 复核：已 push
> （HEAD=origin=06cb818307）、未 release）；上方 2026-12-06 时点 dirty 表述为历史；
> Gate 不变。

---

## 0. 阅读边界、交付物与决策状态

### 0.1 本文回答什么

| 任务要求 | 本文对应章节 |
|---|---|
| 1. `SketchDefinitionV2`/`SketchVertex`/`SketchConstraint`/`SketchSolveResult`/`SketchOutput`/IR DTO schema；`paramsVersion=2` | §2 |
| 2. 私有 backend solver-neutral IR、worker/queue、solved-cache、preflight、dual-read/迁移/回滚 | §3、§4 |
| 3. X-05/X-11/X-08 门；S-4/AT-12 未批准时 Not Runnable；NR-008/009/010/conic 未冻结 | §5 |
| 4. 测试/真栈/迁移 dry-run 计划 | §6 |
| 5. 明确 schema/迁移 ADR 仍需 Owner 批准；AIRR/ADR 批准不等于 schema/native/许可批准 | 文首、§0.3、§7 |

### 0.2 非目标

- 不写产品/shared/backend/web/viewer/native 代码，不启动 live 栈，不 commit/push；
- 不迁移/改写任何真实旧文档，不生成 v2 params，不发布；
- 不宣称 13 实体/约束全表/拖动/诊断/推断/Region/SketchOutput 已实现；
- 不宣称任意 AT 已运行/通过；不宣称 Onshape parity 或 122 接口覆盖；
- 不替代私有 schema/迁移评审、Legal/SBOM、独立 ARB/Security 意见或 Owner 签字；
- 不改变 Gate、Stage 1、G0/G1/G2/G3。

### 0.3 与已批准文档的关系

| 文档 | 关系 |
|---|---|
| `AIRR-AG1-SKETCH-2026-12-06.md` | 本设计的上位 AIRR；A8/A10 `blocked on X-05`，A3/A5/A6/A12 已补 image/conflict/under/Tolerance/reference 负例；本设计不是 AIRR 的替代或批准 |
| `ADR-MAP-15-…-DRAFT.md` | Owner approved 2026-12-06 的实现级附录；其 §3–§10 是实现规则。本文把其中的 schema/迁移规则落为可评审的 B0 设计；冲突时以已批准 ADR-MAP-15 原文为准 |
| ADR-MAP-05/03/04/06/02/01 | 草图域/身份/参数/查询/GS 边界的上位契约；本文只做实现级细化，不重定义 |
| `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md` | BIS/EC 类别级持久化与 backend 模块设计；本文的 `SketchDesign`/`SketchSolveReceipt`/`SketchOutputRecord` 与其一致（字段级细节仍以私有 schema 评审为准） |
| `AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md` | 13 实体/IR/SketchOutput/Region/拖动/推断的设计参考；本文选其与 B0 schema/迁移相关的部分形成审批草案 |
| `AG1-CONTRACT-HARDENING-2026-12-06.md` | CH-S1-01、CH-S2-01..03、CH-S3-01..05、CH-CC1-01..04 作为本文附件；该备忘录本身不是批准 |

### 0.4 决策状态与标记

- **[ADR]**：已批准 ADR/ADR-MAP-15 直接要求；实现不能偏离，偏离需修订 ADR。
- **[DESIGN]**：本文提出的实现级 schema/迁移选择；**需 Owner 批准本文后生效**。
- **[PENDING OWNER]**：需 Owner 书面决定；未决时按 fail-closed/Not Runnable 处理。
- **[BLOCKED]**：受许可、私有仓、X-05/X-11 等外部前置阻塞。
- **[PRIVATE]**：只能在私有 backend 仓实现的字段级/进程级细节；本文只给类别级边界。

> **2026-12-06 批准范围**：**B0-OD-01 已批准**（本文 B0 schema/迁移设计）；
> **AIRR-SKETCH §0.4 修订已生效**。`[PENDING OWNER]`/`[BLOCKED]` 的其余项
> （X-05/X-11/S-4/AT-12/NR-008/009/010/conic/许可）仍为 B1 实施门，未批准。

### 0.5 本次 B0 交付状态

- **已完成**：AIRR SKETCH 按 ADR-MAP-15 §0.4 的实施前文档修订（2026-12-06 生效）；
  本文 schema/迁移设计（2026-12-06 Owner 批准，B0-OD-01）；迁移/测试/dry-run 计划。
- **未完成/未运行**：私有仓 schema/迁移评审；X-05/X-11 处置；S-4/AT-12 数值；
  NR-008/009/010 与 conic 裁决；任何产品代码/迁移执行/真栈 e2e。原“Owner 对本文的
  批准”一项已于 2026-12-06 完成（历史状态保留）。
- **2026-12-07 B1 shared 切片（shared-only）**：`sketch-ir.ts` 增加严格
  `parseSketchDefinitionV2`/`readSketchParams`/`createLegacySolvedSnapshot`/
  `planSketchV2Write`/`parseSolverNeutralSketchIR`/`matchSketchOutputRegionRef`，
  并把 `SketchSolveResult` 容差拆为 `solverLengthTolerance`/
  `solverAngleTolerance` 与审计字段 `modelingToleranceDigest`。详见 §7.1；
  **不是**产品写路径/backend/native/迁移/求解器/真栈/Gate 证据。
- **2026-12-07 B1 backend 服务层切片（私有 MS；StandaloneDb-only；无 v2 持久化）**：
  类别级新增草图设计服务：旧 `Sketch.params` 只读深冻结
  `legacySolvedSnapshot`（不解释 solved、不分配身份）、shared strict parser
  的 v2 design 解析与写计划（`paramsVersion=2`/scope/identity/`RegionRefV2`/
  legacy snapshot/FeatureOp envelope 占位）、只读 `SolverNeutralSketchIR`
  （无 solver、solver/modeling 容差分离）、X-05/X-11/S-4/AT-12/NR/conic 显式
  gates；该切片未新增 BIS schema 类、未持久化 v2、未接 RPC/native/迁移。详见 §7.4；
  **不是**产品写路径、迁移、真栈或 Gate 证据。
- **2026-12-07 B1 M3 sketch BIS 数据迁移切片（私有 MS；StandaloneDb-only）**：
  1.0.4 additive 增加 `SketchDesign`/`SketchSolveReceipt`/`SketchOutputRecord`
  与 `Sketch` 行级标记；显式 `sketchV2`/CLI `--sketch-v2` 把可验证 legacy
  plane/entities/constraints 迁移为 `SketchDefinitionV2` 设计事实 + NamingService
  身份；旧 params 保持只读 `legacySolvedSnapshot`；不写 solved/output/region；
  不接 solver/native/RPC/UI/真栈。详见 §7.6；**不是** solver/native/迁移完成/
  发布/Gate 证据。
- **只读检查**：`scripts/check-contract-freeze.mjs` 与
  `scripts/check-contract-bundle.mjs --mode ci` 在本次 docs 修订前后均为 PASS
  （仅证明契约 manifest 未漂移；不是实现/真栈/Gate 证据）；本次未改
  `docs/architecture/contract-freeze.json`、`docs/contracts/contract-bundle.json`、
  `docs/architecture/modeling-contract-freeze.json` 或 `docs/parity/capability-ledger.json` 的哈希。
- 本设计**不宣称 S-11、实现、Gate 或 release**。

---

## 1. 设计不变量（B0-SK-1..B0-SK-14）

1. **B0-SK-1 设计事实 vs 派生**：名义参数、约束、绑定、引用、分类是设计事实；
   solved 坐标、`SketchSolveResult`、`SketchOutput`、solved-cache/artifact 是带
   revision/validity 的派生，不反写设计 params。
2. **B0-SK-2 单一版本信封**：`paramsVersion=2` 是 v2 草图的唯一**行级**版本；
   文档级协议门是 `contractVersion`/`minWriterContractVersion`/
   `minReaderContractVersion`（CH-CC1-01），以及 P-4 的 L1
   `documentParamsVersion`（若 P-4-O2 采用；同事务维护）。二者只存在于文档级
   版本信封，**不在草图行内重复 `schemaVersion`**；不新增第三套版本。
   `DocumentVersionEnvelope.namingRecordSchemaVersion` **仅**描述命名记录
   schema 代际，**不是**草图/文档 schema 代际，不得复用；若草图未来确需独立
   schema 代际，必须另立字段并同批修订 P-4/CH-CC1。
3. **B0-SK-3 v2 design params 禁 solved 键**：`solved`/`solve`/`__solved`/
   `solvedPosition`/`solvedParams`、整表求解坐标、solved-cache/worker 状态一律不得
   进入 `SketchDefinitionV2`；writer 见到即零写。
4. **B0-SK-4 legacySolvedSnapshot 只读**：旧 `Sketch.params`（v1）的几何数值整体
   无法区分 authored/solved，整体归类只读 `legacySolvedSnapshot`；不嵌入 v2 design
   params，不声称为用户设计值。
5. **B0-SK-5 未知高版本零写**：`paramsVersion>2` → `PARAMS_VERSION_UNSUPPORTED`；
   旧 reader 对 v2 文档只读/拒绝；旧 writer 对 v2 文档拒绝
   （`CONTRACT_WRITER_TOO_OLD`）；禁止 `zod strip`。
6. **B0-SK-6 身份不透明**：`SketchEntityId`/`SketchVertexId`/`SketchCurveId`/
   `SketchConstraintId`/`SketchRegionId` 为文档作用域、创建时分配、永不复用；
   局部 int/数组下标/面积/质心/nearest/bbox/screen 坐标不是身份。
7. **B0-SK-7 绑定创建时持久**：约束 bindings 的 `id/role/side` 在创建时持久；
   求解/冷开/undo 不得 nearest-point 重绑；迁移只用一次性重放且仅接受唯一候选。
8. **B0-SK-8 单一转换/禁止双存**：草图内部只用 `SketchBindingRef`，跨域只用
   `PersistentRefV2`；只允许单向转换，同一绑定不得同时持久两种表示（含旧
   `PersistentRef` 与 `PersistentRefV2` 双形态）。
9. **B0-SK-9 无 `class:"reference"`**：持久 class 只有
   `normal|construction|annotation`；投影/导入来源用 `origin`+`externalRefs`。
10. **B0-SK-10 image 默认无 profile**：`image.profileEligible=false` 默认；
    启用需 Owner 规格补遗 + 显式 `imageProfileSpec` + NR-010 裁决 + 测试。
11. **B0-SK-11 无独立 conflict status**：`SketchSolveStatus` 固定
    `solved|underConstrained|overConstrained|failed`；冲突用 over + diagnostics +
    `conflictRank` 表达；`ok:true` 只能表示 solved。
12. **B0-SK-12 under 默认不可消费**：under 默认 `outputEligible=false`；下游谓词
    必须是 `validity.valid && validity.outputEligible`；`solveStatus` 原样暴露。
13. **B0-SK-13 Tolerance 与 solver/kernel 容差分离**：建模 `Tolerance` 只作建模/
    标注元数据；不进入 IR 数值求解；cache key 分字段。
14. **B0-SK-14 单写权威/原子性**：MS 是唯一写权威；preview/drag frame/preflight
    零写；commit 一个 undo group；迁移/重建不进用户 undo；失败零写/逆序补偿。

---

## 2. 公共 shared DTO / schema 草案（[DESIGN]，非实现代码）

> 下列 TypeScript 形态只用于契约评审；最终命名/字段/判别 union/版本以 shared
> schema 评审与 Owner 对本文的批准为准。13 类几何参数、约束 catalog 的语义以
> ADR-MAP-05 §2.1/§2.2 与 ADR-MAP-15 §3 为准；本文不复制第二套字段语义。
> 表达式类型名 `ExprWithUnits` 仅为语义别名；canonical 名待 PARAMS P-2-O2
> （推荐 `PersistedExpression`，现有 shared 名）；B1 前不得双写/双类型。

### 2.1 身份类型

```ts
type SketchId = string;                 // 文档内唯一；BIS 记录身份
type SketchRevision = number;           // 草图设计 revision（opaque；不是 changeset id）
type SketchEntityId = string;           // lbid_*（文档作用域、创建时分配、不复用）
type SketchVertexId = string;
type SketchCurveId = string;
type SketchConstraintId = string;
type SketchRegionId = string;
type SketchExternalReferenceId = string;
type RegionSignature = string;          // 仅 matcher；不是身份
```

- 所有 ID 不透明，不携带 kind/顺序/面积/坐标/handle/局部整数语义；由命名服务在
  MS 写事务内分配（ADR-MAP-03、ADR-MAP-15 §4.3）。
- `SketchRevision` 由设计记录提交推进（或内容寻址）；`sketchId`/`sketchRevision`
  是逻辑身份，content hash 只做完整性/去重/缓存。

### 2.2 版本信封

```ts
interface SketchVersionEnvelope {
  paramsVersion: 1 | 2;        // 唯一行级版本；1=legacy，2=本设计
  // 文档级版本门不在此行内重复：
  //   DocumentVersionEnvelope.{contractVersion,minWriterContractVersion,
  //     minReaderContractVersion}（CH-CC1-01）
  //   + P-4 L1 documentParamsVersion（若采用；P-4-O2 待定，同事务维护）
  //   namingRecordSchemaVersion 仅用于命名记录 schema，不用于草图/文档代际
  unknownKeyPolicy?: "passthrough";   // params 信封层
}
```

- **B0-FIX（P1-6；P1-10 修订）**：`schemaVersion` 不再作为
  `SketchVersionEnvelope` 的行级字段。文档级写者/reader 门唯一落在
  `DocumentVersionEnvelope.{contractVersion,minWriterContractVersion,
  minReaderContractVersion}`（CH-CC1-01），以及 P-4 的 L1
  `documentParamsVersion`（若 P-4-O2 采用；同事务维护）。`namingRecordSchemaVersion`
  **仅**用于命名记录 schema 代际，**不是**文档/草图 schema 代际；草图若确需独立
  schema 代际，必须另立字段并同批修订 P-4/CH-CC1，不得复用 naming 字段。行级只保留
  `paramsVersion`；若实现确需行级定义版本，使用已批准的 `definitionVersion` 语义，
  不得恢复第二套 `schemaVersion`。

| 输入 | reader | writer | 行为 |
|---|---|---|---|
| 无 `paramsVersion`/`1` | v1 dual-read | 不得直接写 v2 | 旧字段只读；显式迁移才写 2 |
| `2` | v2 | v2 | 正常读写；信封未知键 passthrough |
| `>2` | 拒绝 | 拒绝 | `PARAMS_VERSION_UNSUPPORTED`；零写 |
| v2 文档 + 旧 writer | — | 拒绝/只读 | `CONTRACT_WRITER_TOO_OLD`；不得 strip |
| v2 文档 + 旧 reader | 只读/拒绝 | — | 不得降级解释 |

- 文档级 `contractVersion`/`minWriterContractVersion`/`minReaderContractVersion` 与
  行级 `paramsVersion` 双门；`required = max(doc.minWriterContractVersion ?? 1,
  target.paramsVersion ?? 1)`；`required > caps.maxContractVersion` → 零写。
- 文档级门字段语义：contract 三字段决定读写；P-4 L1 `documentParamsVersion`
  （若采用）决定文档是否已含 v2 对象；`namingRecordSchemaVersion` 只约束命名记录
  schema，不参与草图/文档代际与写者门。
- params 信封层未知键 `passthrough`；QuerySpec/SelectionSpec 语义子对象 strict
  unknown-key fail-closed；`shared strict:false` 不得作为忽略新字段的依据（X-11）。

### 2.3 `SketchDefinitionV2`（设计事实）

```ts
interface SketchDefinitionV2 {
  sketchId: SketchId;
  paramsVersion: 2;
  plane: {
    ref: PersistentRefV2;                  // plane/cPlane 的持久引用（Q-1 形状）
    resolvedFrame: SketchPlaneFrame;       // capture/read 快照（mm/rad）
  };
  unitSystem: { length: "mm"; angle: "rad" };
  entities: SketchEntity[];                // 13 类；名义参数；无 solved 坐标
  vertices: SketchVertex[];                // 持久 ID + role + 设计位置
  constraints: SketchConstraint[];         // 16 手工 + 尺寸子族 + continuity
  externalRefs: SketchExternalReference[];
  origin: {
    featureInstanceId: FeatureInstanceId;
    createdByOpId?: string;                // FeatureOp envelope 未落地前可缺省
  };
  migration?: {
    migrationId: string;
    sourceParamsHash: string;              // 旧 params 只读快照 hash
    migratedAt: string;                    // UTC 审计时间
  };
}
```

- **持久记录信封**（BIS `SketchDesign` aspect）另含行级 `sketchRevision` 与
  `designHash`；`designHash = sha256(canonicalJson(SketchDefinitionV2))`，覆盖
  `paramsVersion/plane/unitSystem/entities/vertices/constraints/externalRefs/
  migration`，**不含** solved artifact/cache/seed（ADR-MAP-15 §3.4）。
- canonical JSON：对象键排序、`undefined` 省略、数组保序、数字有限、无 locale/
  平台格式化；digest 不得以 AST/对象引用/ECInstanceId/时间/随机数为唯一输入。
- `unitSystem` 固定 canonical `mm`/`rad`；显示单位属于 UI 投影，不改变设计事实。
- **`nominalSource?: "user" | "legacySolvedSnapshot"`**（实体/顶点级）是
  ADR-MAP-15 §3.2 的实现级字段，**已由 Owner 2026-12-06 批准 ADR-MAP-15（OD-01）
  随 ADR 一并批准**；本文按已批准字段落 schema，不在 B0-OD-01 重复审批；默认
  `"user"`；仅用于迁移标注，不是 solved 字段、不是新身份。若后续 ADR 修订移除该
  字段，迁移只保留 `migration.migrationId` 级标注，仍不得把旧值声称为 authored。
- 设计事实中禁止的键见 §2.11。

### 2.4 `SketchEntity`（13 类）

```ts
type SketchEntityKind =
  | "point" | "line" | "circle" | "arc"
  | "ellipse" | "ellipticalArc"
  | "bezier" | "fitSpline"
  | "regularPolygon" | "rectangle" | "text" | "image" | "polyline";

interface SketchEntity {
  id: SketchEntityId;
  kind: SketchEntityKind;
  class: "normal" | "construction" | "annotation";
  profileEligible: boolean;                // 有效资格（extractor 可重算）
  origin: "user" | "constructor" | "projected" | "imported";
  externalRefId?: SketchExternalReferenceId;
  nominal: SketchEntityGeometry;           // kind-discriminated；名义值（mm/rad）
  exprParams?: Record<string, ExprWithUnits>; // 表达式意图；P-2-O2 待定；B1 前不得双写
  vertexIds: SketchVertexId[];
  curveIds: SketchCurveId[];
  nominalSource?: "user" | "legacySolvedSnapshot"; // 迁移标注（ADR-MAP-15 已批准）
}
```

> `vertexIds` 仅在 v2 写路径 required（可为空列表）；v1 legacy rows 可缺省，
> dual-read validator 不推断缺失集合（B1-SKETCH-FIX3 修正）。

| kind | 名义几何参数 | 顶点角色 | 闭合/profile 资格 |
|---|---|---|---|
| `point` | `position` | `point` | 不可 profile（`pointHasNoProfile`） |
| `line` | `start`,`end` 顶点 | `start`,`end` | 开曲线；可组装 profile |
| `circle` | `center`,`radius>0` | `center` | 闭合；可 profile |
| `arc` | `center`,`radius>0`,`startAngle`,`sweepAngle≠0` | `center`,`start`,`end` | 开/可闭合；可 profile |
| `ellipse` | `center`,`majorRadius>0`,`minorRadius>0`,`rotation` | `center`,`majorAxis`,`minorAxis` | 闭合；可 profile |
| `ellipticalArc` | ellipse 参数 + `startParameter`/`endParameter`（非退化） | `center`,`start`,`end` | 开/可闭合；可 profile |
| `bezier` | `controlPoints`（2..16，非闭合） | `controlPoint[i]` + `start`,`end` | 开曲线；可 profile |
| `fitSpline` | `points`（≥2）、`closed`、可选起/末导数 | `fitPoint[i]` + `start`,`end` | 开/闭合；可 profile |
| `regularPolygon` | `center`,`firstVertex`,`sides`（3..50 整数） | `center`,`vertex[i]` | 闭合；可 profile；自动约束 |
| `rectangle` | `firstCorner`,`secondCorner`（非退化） | `corner[0..3]` | 闭合；可 profile；自动 H/V |
| `text` | `text`,`fontId`,`fontSize`,`placement`，可选 `glyphContours` | `anchor`,`corner[0..3]` | annotation；glyph 有效才可 profile |
| `image` | `imageRef`（resolved asset）、`placement`（可逆） | `corner[0..3]` | annotation；**默认不可 profile** |
| `polyline` | `points`（≥2 distinct）、`closed`,`constrained` | `vertex[i]` | 开/闭合；可 profile |

**逐类校验（fail-closed；错误码沿用 ADR-MAP-15 Appendix A）**：

- 所有坐标/半径/角度有限；半径/轴长 > 0；arc `sweepAngle !== 0`；
  ellipticalArc 参数不退化；rectangle 非零宽高；polygon `sides` 3..50 整数；
  bezier 2..16 且 `closed` 不支持；fitSpline ≥2、导数有限；text 内容/字体/placement
  有效；image 引用 resolved 且 placement 行列式非零；polyline ≥2 不同点。
- 生成角点/控制点/插值点必须在构造时分配稳定 `SketchVertexId`；失败构造不得发布
  任何 entity/vertex/curve ID（校验先于分配）。
- **image**：`imageId` 与 corner IDs 必须分开；**NR-010 未裁决前不得冻结 image
  字段**；不得用位图边界/alpha/占位轮廓冒充 profile。
- **text**：glyph 轮廓必须闭合、≥3 点、非自交、面积 > `areaTolerance`；字体不可用
  → `sketch/text-glyph-missing`，不得用占位字形。
- **conic（Part Studio §3.6.4）**：不在 SK 13 函数内，也不在本表 13 类内；
  **分类未裁决前不得为其冻结字段**（实体类型/工具派生/后置三选一）。

### 2.5 `SketchVertex`

```ts
type VertexRole =
  | "point" | "start" | "end" | "center"
  | "majorAxis" | "minorAxis"
  | `controlPoint[${number}]` | `fitPoint[${number}]`
  | `corner[${number}]` | `vertex[${number}]` | "anchor";

interface SketchVertex {
  id: SketchVertexId;
  entityId: SketchEntityId;
  role: VertexRole;                 // (entityId, role) 幂等键
  nominal: { x: number; y: number }; // 设计位置（mm；草局部系）
  nominalSource?: "user" | "legacySolvedSnapshot"; // ADR-MAP-15 已批准
}
```

- `(entityId, role)` 唯一；同一角色重复分配返回同一 `SketchVertexId`。
- `void` 构造函数（rectangle/regularPolygon/polyline/text/image）也分配角点/锚点。
- 顶点是设计位置，不是 solved 坐标；solved 位置只在 `SketchOutput`/结果 envelope。
- 删除即 tombstone，ID 不复用；undo 恢复原 ID；copy/mirror/import/fork 重生成或
  显式映射（ADR-MAP-03）。

### 2.6 `SketchConstraint`

```ts
type ManualConstraintKind =
  | "coincident" | "concentric" | "curvature" | "equal" | "fix" | "flow"
  | "horizontal" | "midpoint" | "normal" | "parallel" | "perpendicular"
  | "pierce" | "symmetric" | "tangent" | "vertical" | "dimension";

type DimensionSubfamily =
  | "horizontal" | "vertical" | "minimumDistance" | "angle"
  | "diameter" | "radius" | "arcLength" | "splinePoint"
  | "sketchToPlane" | "centerline";

type SketchBindingRef =
  | { kind: "entity"; id: SketchEntityId }
  | { kind: "curve"; id: SketchCurveId }
  | { kind: "vertex"; id: SketchVertexId; role: VertexRole }
  | { kind: "origin" }
  | { kind: "external"; ref: PersistentRefV2; role?: string };

interface SketchConstraintBinding {
  ref: SketchBindingRef;
  role: string;                    // 约束内语义角色
  side?: "start" | "end" | "left" | "right" | "positive" | "negative" | string;
}

interface SketchConstraint {
  id: SketchConstraintId;
  kind: ManualConstraintKind;
  bindings: SketchConstraintBinding[];  // 创建时持久 id/role/side
  pairs?: Array<[number, number]>;      // coincident 等显式成对
  dimension?: {
    subfamily: DimensionSubfamily;
    expr?: ExprWithUnits;               // 可选表达式意图；P-2-O2 待定；B1 前不得双写
    nominal: Quantity;                  // canonical mm/rad 求值快照
    driving: boolean;                   // accept-as-driven 只能显式改
    branch?: "acute" | "obtuse" | "directed";
    tolerance?: Tolerance;              // 建模/标注；不是 solver 容差
    // B0-FIX：不设独立 precision；显示精度只存在于 Tolerance.precision
    // （整数 0..6 或 "workspace"），不得双写。
  };
  continuity?: "G1" | "G2" | "G3";      // 约束属性，不是新 kind
  origin: "user" | "constructor" | "projected" | "imported";
  groupId?: string;                     // 一次手势/操作组
  sourceOpId?: string;                  // FeatureOp envelope 未落地前可缺省
  deletable: boolean;
  inference?: { rule: string; suppressKey?: string; confidence?: number };
  acceptedAsDriven?: boolean;
  acceptedConflictIds?: SketchConstraintId[];
}
```

- **连续性是属性**：`tangent→G1`、`curvature→G2`、`flow→G3`；禁止
  `kind:"G2"` 之类伪约束。
- **工具派生复合**（offset/mirror/slotWidth/rectangle/polygon/polyline 自动约束）
  单独分层：`origin:"constructor"` + `groupId`/`sourceOpId`；不得混入手工 16 行表。
- **绑定持久化**：创建时必须解析到恰好一个目标；失败零变更
  （`sketch/missing-binding`/`sketch/ambiguous-binding`）；求解/冷开/undo 不得按
  nearest-point 重绑；删除/悬空即 `sketch/stale-binding` + 阻断。
- **无 `class:"reference"`**：reference 只是 UI/投影派生分类；来源用
  `origin`+`externalRefs`。
- **单一转换**：`SketchBindingRef→PersistentRefV2` 只在 shared 单一实现
  （`toPersistentRef(binding, scope)`）；`{kind:"curve"}` 的目标
  `PersistentRefV2{kind:"sketchCurve"}` 仍待 Owner 批准（B-15-10/OPEN-05）；未批准前
  退化为 owning entity + role。禁止双存，也禁止同时持久旧 `PersistentRef` 与
  `PersistentRefV2` 两种形态。
- **Tolerance 适用性**（ADR-MAP-15 §8.4）：弧长与单线距离（退化）不适用 →
  `sketch/tolerance-not-applicable`；量纲不符 → `sketch/tolerance-semantics-mismatch`；
  不得“接受但不使用”。“单线距离”精确定义待 Owner/规格冻结。
- **显示精度唯一字段（B0-FIX P1-2）**：`Tolerance.precision` 是唯一持久显示精度字段，
  取整数 `0..6` 或 `"workspace"`；其他值 `invalidTolerance`。`SketchConstraint.dimension`
  不再有独立 `precision` 字段；UI 若需独立显示精度，必须另立字段/ADR，不得在
  dimension 与 Tolerance 间双写。
- **NR-008（skConstraint 绑定）/NR-009（ConstraintType 全集）未裁决前**，不得
  冻结对应字段/枚举；`length` 旧约束只在能唯一表达为 minimumDistance 时迁移。

### 2.7 `SketchExternalReference`

```ts
interface SketchExternalReference {
  id: SketchExternalReferenceId;
  derivation: "project" | "intersect" | "use" | "import";
  source: QuerySpecV2 | PersistentRefV2;   // Q-1/Q-2 形状；ADR-MAP-06 的持久来源
  sourceRevision: SketchRevision | VersionRef;
  sourceConfig: ConfigContext;
  resolutionState: "resolved" | "stale" | "ambiguous" | "unsupported";
  entityToSource: Array<{
    entityId: SketchEntityId;
    sourceRef: PersistentRefV2;
  }>;
}
```

- 外部引用是持久来源，不是求解器每次重投影的临时结果；`entityToSource` 只在唯一
  映射时更新。
- 未解析实体 `profileEligible=false`；相关约束/输出 fail-closed；不得用旧坐标/
  最近边/折线近似冒充 resolved。
- 旧 `SketchExternalReferenceDto` 的数字 `entityIds`/`localEntityId`/
  `LubanTopologyId` 只在 legacy；v2 不得把裸 topology id 当持久引用（ADR-MAP-03/
  06）。TopologyRef 迁移完成前，新写不得冻结新字段。
- **B0-FIX P1-1（Q-1/Q-2 已于 2026-12-06 批准；原 PENDING）**：本文示例统一使用 `PersistentRefV2`/
  `QuerySpecV2`（带 `refVersion:2`、完整 scope、`queryVersion:2`、每节点 `nodeId`）。
  Q-1/Q-2 尚未由 Owner 批准；未批准前**不得新写任何持久 ref/query 形态**（旧形态
  也不得新写）。若实现期 shared 仍只有旧类型名，只允许 adapter 过渡别名
  （映射到 V2 目标），不得在同一持久载荷中双写旧/新形态；Q-1/Q-2 批准时收紧为
  唯一 V2 形状。

### 2.8 `SketchSolveResult`

```ts
type SketchSolveStatus =
  | "solved" | "underConstrained" | "overConstrained" | "failed";

interface SketchSolveResult {
  sketchRevision: SketchRevision;
  designHash: string;
  config: ConfigContext;
  status: SketchSolveStatus;
  dof: number;
  residualMax: number;
  iterations: number;
  solverId: string;
  solverVersion: string;
  solverLengthTolerance: number;    // 统一命名；不与 modelingTolerance 混用
  solverAngleTolerance: number;     // 统一命名；不与 modelingTolerance 混用
  seed: number;
  diagnostics: Diagnostic[];
  failedConstraintIds: SketchConstraintId[];
  redundantConstraintIds: SketchConstraintId[];
  conflictRank: Array<{
    constraintId: SketchConstraintId;
    rank: number;
    reason: string;
  }>;
  acceptedAsDrivenIds: SketchConstraintId[];
  solvedHash: string;               // envelope + solved 输入
  validity: {
    valid: boolean;                 // 信封/数学有效
    outputEligible: boolean;        // 可被下游消费
    envelopeComplete: boolean;
    residualsFinite: boolean;
    solvedHashMatches: boolean;
  };
  solved: {
    entities: SolvedSketchEntity[];
    vertexPositions: Record<SketchVertexId, SketchPoint2>;
    draggedSet: SketchVertexId[];
  };
  ok: boolean;                      // 仅 status==="solved" 时为 true
}
```

| status | 含义 | `ok` | `validity.valid` | `outputEligible` | 下游 |
|---|---|---|---|---|---|
| `solved` | 残差在容差内，DOF=0 | true | true | true | 可生成 `SketchOutput`；按 revision 消费 |
| `underConstrained` | 残差在容差内，DOF>0 | **false** | true（数学有效） | **false（默认）** | 可显示/测量/诊断；特征/BOM/导出/装配/AI 消费 → `sketch/solve-not-consumable` |
| `overConstrained` | 冲突/冗余/rank>DOF | false | false | false | 不生成输出；诊断可显示；accept-as-driven 后可重解 |
| `failed` | 不收敛/迭代/超时/worker fault/非法 IR | false | false | false | 不生成输出；last-healthy 仅显示 |

- **不新增 `conflict` status**：冲突 = `overConstrained` + diagnostics
  （`sketch/conflicting-constraints`、`sketch/redundant-constraint`、
  `sketch/duplicate-constraint`）+ `failedConstraintIds`/`redundantConstraintIds`/
  `conflictRank`。
- `ok:true` 只能表示 solved；不得掩盖 under/over/failed。
- `conflictRank` 确定性排序：建议键
  `(failureClass: failed < redundant, createdSeq, constraintId)`；rank 从 1 递增；
  不得依赖未排序 diagnostics 的副产品。
- `solvedHash` 覆盖 envelope + solved 输入（不含 worker 私有状态）；MS 必须重算并
  比对，不匹配 `sketch/solve-envelope-invalid`。
- `dof` 与状态一致：solved/over 时 0；under 时 `baseDof-rank>0`；failed 时 0
  （未定义）并带诊断。

### 2.9 `SketchOutput`

```ts
interface SketchOutput {
  sketchRevision: SketchRevision;
  designHash: string;
  config: ConfigContext;
  entities: SketchOutputEntity[];     // 含有效 profileEligibility
  vertices: SketchOutputVertex[];     // 稳定 ID + role + solved position
  curves: SketchOutputCurve[];        // 持久 SketchCurveId + 端点/闭合
  regions: SketchOutputRegion[];      // RegionRefV2 + loops/edgeTokens
  wires: SketchOutputWire[];          // 开线（不是 region）
  diagnostics: Diagnostic[];
  validity: {
    valid: boolean;
    outputEligible: boolean;
    solveStatus: SketchSolveStatus;
    solvedHash: string;
    sketchRevision: SketchRevision;
  };
}
```

- 只有 `SketchSolveResult` 通过信封校验、`validity.valid` 且 status 不是
  failed/over 时才生成（under 可生成供显示/测量，但默认不可下游消费）。
- `designHash`/`sketchRevision` 必须与当前设计一致；否则
  `sketch/stale-design-hash`/`sketch/stale-revision` fail-closed。
- 下游只读 `SketchOutput`（按 revision），不读可变旧 `Sketch.params` 的 solved
  坐标；region 必须带 `RegionRefV2{sketchId,regionId,signature?,sketchRevision?,
  paramsVersion?}`（QUERY §1.2），不得 `regions:number[]`/`regionIndex`/面积回退。
  `RegionRef` 仅是 ADR-MAP-06 §2.1 的 legacy 只读别名，v2 新写/持久化不得使用。
- image 永不进入 region/profile；text 按 glyph 有效资格；construction 永不入 region。

### 2.10 `SolverNeutralSketchIR`

```ts
interface SolverNeutralSketchIR {
  irVersion: "solver-neutral-sketch-ir-v1";
  sketchRevision: SketchRevision;
  designHash: string;
  paramsVersion: 1 | 2;
  plane: SketchPlaneFrame;            // 已解析局部系；不含 workplane handle
  unitSystem: { length: "mm"; angle: "rad" };
  seed: number;                       // 求解确定性种子
  tolerances: {
    solverLengthTolerance: number;    // 统一命名
    solverAngleTolerance: number;     // 统一命名
  };
  iterationBudget: number;
  deadlineMs?: number;
  entities: Array<{
    id: SketchEntityId;
    kind: SketchEntityKind;
    params: SketchEntityGeometry;     // 名义值；不含 libslvs handle/常量
    vertices: Array<{ id: SketchVertexId; role: VertexRole }>;
    construction: boolean;            // 仍参与求解
    exprDependencies?: string[];      // 名义值已求值
  }>;
  constraints: Array<{
    id: SketchConstraintId;
    kind: ManualConstraintKind;
    bindings: SketchConstraintBinding[]; // 持久 (id, role, side)
    dimension?: {
      subfamily: DimensionSubfamily;
      nominal: Quantity;              // 已求值；不传建模 Tolerance
      driving: boolean;
      branch?: string;
    };
    continuity?: "G1" | "G2" | "G3";
    origin: "user" | "constructor" | "projected" | "imported";
    groupId?: string;
    sourceOpId?: string;
  }>;
  draggedSet: Array<{ vertexId: SketchVertexId; target: SketchPoint2 }>;
  initialParams?: SolvedVertexParams; // warm start
  motionPolicy?: {
    minimizeMovement?: boolean;
    anchorVertices?: SketchVertexId[];
    preventFlip?: boolean;
  };
  modelingToleranceDigest?: string;   // 仅审计；不进入数值求解
}
```

**硬规则**：

- IR 中不得出现 libslvs 常量、数值 handle、workplane、首点锚定语义、4-state 映射；
  不得把建模 `Tolerance`（fit/deviation/limits 等）作为几何求解输入。
- 约束按稳定顺序传给求解器（`createdSeq`/ID 的确定性顺序）；不得依赖 Map/
  对象属性迭代顺序。
- `initialParams`/`draggedSet` 只来自受控求解会话，不从客户端自由文本读入。
- `seed`、`solverId`/`solverVersion`、`solverLengthTolerance`/`solverAngleTolerance`
  进入结果 envelope 与 cache key；同 design/config/solver 版本/seed 必须复现同一解。

### 2.11 禁止键、drop 规则与验证矩阵

**v2 design params（`SketchDefinitionV2` 及实体/顶点/约束/外部引用）禁止**：

1. `solved`/`solve`/`__solved`/`solvedPosition`/`solvedParams` 及求解器整表坐标；
2. solved-cache envelope、worker 私有状态、分支簿记、warm start；
3. `regions:number[]`、`regionIndex`、面积降序下标/质心/数组下标；
4. libslvs handle/常量/workplane、内核 FaceId/EdgeId/ECInstanceId、`bodyKey`、
   `localEntityId`、`CacheId`/`subEntityId`、屏幕坐标/行号；
5. 旧 params 的 `solved*`/`__solved*` 兼容键（v2 writer 见到即拒绝）。

**drop 规则**：显式迁移到 v2 后，v2 design params 不复制任何 solved-only 字段；
无法表示为名义设计字段的 solved-only 状态（worker/缓存/整表解/分支簿记）直接
丢弃、不迁移；旧值只保留在旧 params/legacy 子对象或 `legacySolvedSnapshot` 引用中，
用于双读与回滚。求解器不得把旧值当权威初值，除非作为一次性、可重建的
`SketchSolveSeed` 派生 artifact。

**错误码（locale-neutral；沿用 ADR-MAP-15 Appendix A）**：

| 类别 | 代表错误码 |
|---|---|
| 版本/信封 | `PARAMS_VERSION_UNSUPPORTED`、`SCHEMA_VERSION_UNSUPPORTED`（仅 EC/命名记录 schema）、`CONTRACT_WRITER_TOO_OLD`、`sketch/high-version`、`sketch/invalid-envelope` |
| solved 键/位置回退 | `sketch/legacy-solved-field`、`sketch/backend-specific-handle`、`sketch/positional-reference` |
| 绑定 | `sketch/missing-binding`、`sketch/ambiguous-binding`、`sketch/stale-binding`、`sketch/prevented-rebind`、`sketch/tombstoned-id` |
| 迁移 | `sketch/legacy-unresolved`、`sketch/unknown-kind`、`sketch/unknown-constraint-kind` |
| 求解 | `sketch/solve-envelope-invalid`、`sketch/solved-hash-mismatch`、`sketch/over-constrained`、`sketch/solve-not-consumable`、`sketch/worker-fault` |
| 拖动 | `sketch/drag-session-stale`、`sketch/drag-session-cancelled`、`sketch/drag-frame-stale`、`sketch/drag-commit-stale`、`sketch/drag-backpressure` |
| profile/region | `sketch/profile-image-not-eligible`、`sketch/profile-open`、`sketch/profile-self-intersect`、`sketch/profile-ambiguous-nesting`、`sketch/region-signature-mismatch` |
| Tolerance | `sketch/tolerance-not-applicable`、`sketch/tolerance-semantics-mismatch`、`sketch/invalid-tolerance` |

- `SCHEMA_VERSION_UNSUPPORTED` 只用于 EC schema / `namingRecordSchemaVersion`
  （命名记录）代际；草图文档门使用 contract 三字段与行级 `paramsVersion`，
  不得把 `namingRecordSchemaVersion` 当草图/文档代际。

### 2.12 契约负例（schema 评审必须逐项）

| 负例 | 期望 |
|---|---|
| v2 design params 含 `solved*`/`solve`/`__solved*` | `sketch/legacy-solved-field`；零写 |
| 持久 `class:"reference"` | 契约拒绝 |
| 同一绑定双存 `SketchBindingRef` + 等价 `PersistentRefV2`，或旧/新 ref 双形态 | 契约拒绝（单一转换） |
| `status:"conflict"` | 契约拒绝（只允许 over + diagnostics） |
| under 输出被特征/BOM/导出/装配/AI 消费 | `sketch/solve-not-consumable` |
| image 请求 profile | `sketch/profile-image-not-eligible` |
| 弧长/单线距离携 Tolerance | `sketch/tolerance-not-applicable` |
| 未知高行级 `paramsVersion` 或文档级 `contractVersion`/`minWriterContractVersion`/`minReaderContractVersion`（及 P-4 L1 `documentParamsVersion`，若采用） | fail-closed；零写；行级无独立 `schemaVersion` |
| 把 `namingRecordSchemaVersion` 当作草图/文档 schema 代际，或以其替代 contract 写者门 | 契约/设计评审拒绝；该字段仅约束命名记录 schema |
| 旧 writer 写 v2 | `CONTRACT_WRITER_TOO_OLD`；零写、不 strip |
| solved 键出现在 v2 writer 的未知键 passthrough 路径 | 在语义校验阶段拒绝（passthrough 不放宽） |

---

## 3. 私有 backend 设计（类别级；[PRIVATE] 实现细节不写路径）

### 3.1 权威与进程边界

| 角色 | 职责 | 禁止 |
|---|---|---|
| MS（唯一可写） | briefcase、写租约/ACL、BIS 写回、preflight、文档锚点解析、迁移/报告、journal/undo | 全表求解塞进事件循环；长时间持锁 kernel；GS 回调 |
| 专用 Slvs worker（或未来绳墨专用 worker） | 草图求解/拖动帧/诊断；有界队列、watchdog/heartbeat、crash receipt、重启退避 | 并入通用 GS kernel worker；SLVS handle/常量越过 worker 边界；持 briefcase/ACL |
| web/viewer | 只读显示、capture、装饰件投影 | 生成 ID、持久化选择、作为事实源 |
| GS（未来 AG3） | 纯函数几何求值 | 持 briefcase/回调 MS；本设计不依赖 GS |

- worker 崩溃只杀该 worker，MS 存活；op 标 `faulted`；last-healthy 只显示、不可
  作为 current 消费（ADR-MAP-02、ADR-MAP-15 §6.2）。
- 未来绳墨可插拔：只经 solver-neutral 契约；本设计不宣称绳墨可用。

### 3.2 IR 构建与求解流水线（[DESIGN]）

```text
applyFeatureOp(insertSketch/updateSketch/commitSketchDrag/...):
  1. MS: auth/ACL(doc.write)/写租约 -> strict schema/paramsVersion/writer gate
  2. 解析 plane/externalRefs 的 QuerySpecV2/PersistentRefV2 at sourceToken+config；
     未解析 => 零写 + 结构化错误
  3. 权威求值 exprParams/单位/量纲（失败零写，不回退 0）
  4. 构造 SolverNeutralSketchIR（名义值 + seed/tolerances/budget/deadline；
     不含 modeling Tolerance）
  5. 专用 worker solve -> SketchSolveResult + solvedParams
  6. MS 校验 envelope：schema/solvedHash/finite/versions/tolerance/designHash
     - failed/over => 不生成 SketchOutput；设计零写；诊断可缓存
     - solved/under => 写 SketchDesign（仅设计事实）+ solve/output artifact
       （同一 operation group）
  7. 返回 FeatureOpResult/receipt；一次用户动作一个 undo group
```

- 拖动：start/frame/cancel 零持久写；commit 时后端重解（不信任客户端 solved），
  只写最小设计 delta（被拖自由 DOF）+ 可重建 seed artifact；stale base/lease/
  digest 零写。
- 推断约束在提交时转为真实 `SketchConstraint` 行（`origin:"constructor"` +
  groupId/sourceOpId）；只推断一次，加载/重建不得重猜。
- accept-as-driven 只能由显式命令改变 `dimension.driving`；求解器永不自动翻转。

### 3.3 专用 worker / queue 机制（数值配额 [PENDING OWNER]）

| 机制 | 规则 | 数值 |
|---|---|---|
| 每会话 in-flight | 最多 1 个求解帧；客户端合并/最新帧优先 | 固定机制 |
| 每会话队列 | 深度 1；旧帧直接丢弃，不排队 | 固定机制 |
| 帧序 | `frameSeq` 严格单调；旧帧/旧 session 响应丢弃（防 stale-clobber） | 固定机制 |
| 会话刷新 | `baseRevision` 变化 → `sketch/drag-session-stale`，会话终止 | 固定机制 |
| deadline | 服务端 clamp；超时返回 `cancelled`/`failed`，不阻塞事件循环 | **待 Owner（S-4/AT-12）** |
| 每用户会话数 / 帧率 / payload / 空闲超时 | 有上限；超限拒绝/背压 | **待 Owner（S-4/AT-12）** |
| 取消 | 协作式 `cancelToken`/`cancelSketchDrag`；不宣称硬取消/in-flight 强杀 | 固定机制 |
| 过载 | `sketch/drag-backpressure` + `retryAfterMs`；不假成功 | 固定机制 |
| 限流分桶 | 拖动帧走独立 token bucket，不受普通 HTTP RPC 100/15min 直接拒绝 | 固定机制 |

- 数值未获 Owner 书面批准（AT-12）前只记录机制，**AT-12 记 Not Runnable/No Pass**；
  不得宣称交互达标。
- worker fault：保留上一帧显示 + 诊断；不得假成功或把部分解当 valid。

### 3.4 solved-cache / artifact

| Key | 组成 | 说明 |
|---|---|---|
| `SketchSolveKey` | irVersion + designHash + paramsVersion + configDigest + solverId/Version + solverLengthTolerance + solverAngleTolerance + seed + mode + initialParamsDigest + draggedSetDigest | 仅求解相关；**不含 modelingTolerance** |
| `SketchOutputKey` | SketchSolveKey + solvedHash + extractorVersion + profileTolerances(digest) | 派生输出/region artifact |
| `ArtifactKey` | content hash（SHA-256 bytes） | 完整性/去重；不是逻辑输出身份 |

- cache 命中不等于当前：必须校验 designHash/sketchRevision/config/solver version/
  tolerances/seed；任一不符即丢弃重算。
- failed/over 诊断可缓存供 UI 复现，但**永不**产生 `SketchOutput`/valid artifact。
- solved 坐标/曲线/region 作为 content-addressed artifact；逻辑身份仍是
  `sketchRevision`/`RegionId`；hash 只做完整性/去重/缓存。
- modeling/solver/kernel 公差分字段命名，不得用未限定 `tolerance` 混淆。
- cache 可丢弃/重建；不写设计 params、不进版本 pin、不参与身份。

### 3.5 preflight 与零写

```text
validate -> plan (纯) -> 写事务前 recheck token/lease/planDigest
  -> begin BriefcaseTxns/operation group -> write -> recheck -> commit
```

- preview/preflight/validate 零写；失败零写；planDigest/base 变化拒绝。
- commit 只写脏端口/被触碰对象；一个逻辑 operation group 可含多物理事务；失败按
  逆序补偿；不得半组成功。
- 迁移/重建/冷开修复不进用户 undo 栈；preview/cancel/no-op/准入失败不产生
  journal/undo 条目。
- 读 API 不分配 ID、不迁移、不 rebuild、不写 ledger/journal；懒初始化必须与用户
  写事务分离并审计。

### 3.6 Dual-read

```text
readDocument(doc):
  gate = checkCanRead(identity, readerCaps)        // 未知高版本 fail-closed
  if gate.fail -> structured read-only/refuse
  for each sketch:
    paramsVersion = sketch.paramsVersion ?? 1
    if 1 -> read legacy params (v1 reader; read-only)
    if 2 -> read SketchDesign (v2 design)
    if > 2 -> PARAMS_VERSION_UNSUPPORTED
  derived: SketchOutput/compiled refs only if revision/designHash/solvedHash match
```

- 读路径永远不自动迁移、不分配 ID、不 rebuild、不写 ledger。
- 旧文档可一直只读；写时由写者门判定。
- 旧 `SketchSolveStateDto.status="ok"` 且 `dof>0` 必须显示为 under，不得显示
  “完全约束”；旧 `conflicting` 映射 over。

### 3.7 迁移（lazy / dry-run / report）

- **触发**：首次对某 sketch 执行 v2 写；在同一事务内显式迁移被触碰对象及其依赖
  闭包；不批量改写整个旧文档；未触碰对象保持 legacy。
- **证据**：可验证 provenance AND 迁移前 `preMigrationHash`/`preMigrationRevision`
  证明且无破坏性编辑；缺一 → `legacy-unresolved` + 重选；不得按当前唯一 ID/
  area/index/centroid/nearest/bbox 兜底。
- **一次性 nearest-point 重放**：

```text
for each legacy constraint needing side/role:
  load the PRE-MIGRATION stored geometry snapshot (not post-migration rebuilt)
  enumerate all candidate bindings under the old nearest-point rule
  if exactly one candidate within the old tolerance:
      persist that (vertexId, role, side) into the new constraint
  else:
      mark legacy-unresolved; require user reselect; do NOT guess
never rerun this replay on subsequent rebuilds
```

- **状态**：迁移 resolution 唯一采用 NAMING `LegacyNameMapping.resolution`：
  `unique`/`ambiguous`/`missing`/`unsupported`；只有 `unique` 写 v2；其余保留
  legacy 只读并要求重选。报告/UI 的“mapped”文案只是 `unique` 的显示投影，不是
  持久枚举（UI 文案映射见 NAMING §2.3.1）。
- **报告**（CH-N1-02）：至少 `legacyKind`、`legacyKey`、`sketchId`、
  `sketchRevision`、`paramsVersion`、`preMigrationHash`/`preMigrationRevision`、
  `extractorVersion`（region）、`resolution`、`evidenceHash`、`migrationId`、
  `candidateSet`、`reselectActions`、`createdAt`。
- **幂等**：同一 `migrationId` 重复执行不得重复分配/写边；已有映射直接复用。
- **批量迁移**：维护命令（dryRun/apply + backup/checkpoint + report），需 Owner
  批准、不进用户 undo 栈；失败零写、旧文档只读、报告可回放。
- **旧 fixture**：至少覆盖简单草图、弧/切点/偏移绑定、样条、external refs、旧
  solved 坐标、region index 和负例；迁移前后对比几何/拓扑/region/solve 结果。

### 3.8 回滚与 feature flags

| Flag | 默认 | 关闭时行为 |
|---|---|---|
| `sketchV2` | off | 旧 5 实体/19 约束路径只读；新写停止 |
| `paramsV2` | off | v1 reader/writer 可用；v2 文档只读 |
| `namingV2` | off | 新分配停止；旧读路径 + K1 fail-closed；ledger 只读 |

- 开关必须服务端 + 文档版本双重校验；不得只靠前端 flag。
- 回滚：关闭 v2 写；保留旧 reader；v2 记录只读；不删 schema/records；不做 schema
  downgrade；迁移前备份/checkpoint；失败可恢复。
- sketch/region 可退回 K1 fail-closed；禁止把 v2 `SketchDefinition` 展开回旧
  solved params/int/area 索引冒充等价回滚。
- 部署回滚不得让旧 build 服务 v2 文档；发布/回滚检查必须验证写者门。

### 3.9 失败原子性

| 失败 | 持久写 | 输出/消费 | 恢复 |
|---|---|---|---|
| schema/params/IR 非法 | 0 | 无 | 结构化错误；last-healthy 仅显示 |
| solver failed/over | 0（不写设计） | 无 SketchOutput | 诊断可存；重解 |
| worker crash | 0 | op fault；last-healthy 不可消费 | worker 重启/退避；MS 存活 |
| drag frame 失败/超时 | 0 | 保留上一帧 | cancel；无 undo 条目 |
| drag commit stale base/lease/digest | 0 | 拒绝 | 重新拖动/刷新 |
| migration 无法唯一映射 | 0（不改旧文档） | legacy-unresolved + 重选 | 旧只读；报告可回放 |
| 旧 writer 写 v2 | 0 | 拒绝 | 升级 writer/写者门 |
| 未知高版本 | 0 | 只读/拒绝 | 升级 reader；不猜测 |
| 事务补偿失败 | 0 或 fatal | 阻断后续写/下游 | 记 fault；恢复流程；不得半组成功 |

---

## 4. BIS/EC 持久化映射（类别级；与 AG1-BIS-SCHEMA-BACKEND-DESIGN 一致）

| 记录/aspect | 内容 | 规则 |
|---|---|---|
| `Sketch`（现有）additive | `sketchId`、`paramsVersion`、`sketchRevision`、`designHash`、`lastReceiptId?` | v1 仍读现有 params；v2 只读 `SketchDesign` |
| `SketchDesign`（UniqueAspect） | `paramsVersion=2`、`sketchRevision`、`designHash`、`definitionJson`（`SketchDefinitionV2` canonical JSON）、`planeJson`、`unitSystemJson`、`updatedAt/By` | 设计事实；**禁止 solved 坐标** |
| `SketchSolveReceipt`（cache） | `receiptId`、`sketchId`、`sketchRevision`、`designHash`、status、dof、solverId/Version、`solverLengthTolerance`/`solverAngleTolerance`、seed、solvedHash、envelopeValid、createdAt | cache；可丢弃；不产生设计事实；BIS 字段名应对齐统一命名 |
| `SketchOutputRecord`（cache） | `outputId`、`sketchId`、`sketchRevision`、`designHash`、outputEligible、outputHash、extractorVersion、artifactLocator、createdAt | 派生 `SketchOutput`/region；按 revision 消费 |
| `LegacyNameMapping`/`NamingOperationReceipt`（ledger aspects） | 迁移映射/证据/报告 | append-only；不进用户 undo |

- `SketchDesign` 不包含 `solved`/`solve`/`__solved` 键；v2 writer 见到即
  `sketch/legacy-solved-field`/`sketch/invalid-envelope` 拒收。
- solve envelope 失败（failed/over）不生成 `SketchOutputRecord`；under 默认
  `outputEligible=false`。
- `SketchRevision` 是草图求值版本，不是 changeset id/OpLog 序号。
- BIS 类名/字段名/索引/物理模型（`LubanCAD` additive vs 独立 schema）由私有 schema
  ADR/CCB 决定；本文不冻结。

---

## 5. 门禁与未决项（实现前必须收敛）

### 5.1 X-05：非 invertible 草图覆写（[BLOCKED]；2026-12-06 批准后仍为 B1 实施门）

- 当前 `insertSketch`/`updateSketch` 整体覆写非 invertible；失效日期 2026-12-31
  （`docs/architecture/EXCEPTIONS.md` X-05）。
- **A8（拖动一次 undo）与 A10（推断约束持久 + 可撤销）标注
  `blocked on X-05 resolution`；X-05 关闭前不得记 PASS/完成。**
- 关闭条件：补可逆 op（最小设计 delta + 可逆事务）或正式 HITL（预览→确认→提交）
  + 审计，并更新例外登记；不得把现状当“可撤销已完成”。
- 拖动 commit/accept-as-driven/推断 commit 必须各自一个 undo group；不得伪造完整
  undo/幂等。

### 5.2 X-11：`strict:false` / 无运行时握手（[BLOCKED]；2026-12-06 批准后仍为 B1 实施门）

- `shared` `strict:false`；`interfaceVersion` 无运行时协商；旧 writer 可能 strip
  v2 字段；失效日期 2026-12-31。
- 实施前必须关闭或书面续期，并实现 capability handshake + unknown-key passthrough；
  写者门不能依赖类型系统。
- 未关闭前，v2 writer 必须服务端校验 envelope/未知键，不能依赖旧 reader 合作。
- **版本门字段边界**：文档级写者门用 `contractVersion`/
  `minWriterContractVersion`/`minReaderContractVersion`（+ P-4 L1
  `documentParamsVersion`，若采用）；`namingRecordSchemaVersion` 只约束命名记录
  schema，不是草图 schema 代际。草图若未来需要独立 schema 代际，必须另立字段并
  同批修订 P-4/CH-CC1，不得复用 naming 字段。

### 5.3 X-08：libslvs GPL-3.0-only（[BLOCKED]）

- libslvs 仅纯云 SaaS 专用 worker；on-prem/客户端交付前必须替换为绳墨或取得独立
  Legal 结论；SBOM/许可清单同 PR。
- Slvs 常量/handle/workplane/首点锚定语义不得越过 worker/backend 边界；专用
  worker 不并入通用 GS worker。
- 本设计不宣称绳墨可用或任意第二求解后端已接入。

### 5.4 S-4/AT-12：交互/规模预算（[PENDING OWNER]；2026-12-06 未批准，仍为 B1 实施门）

- 拖动 p95、solve deadline、会话数、帧率、队列深度、payload、空闲超时、1k 实体/
  5k 约束基准的阈值/机器/fixture/seed 均无 Owner 书面批准。
- **未批准前 AT-12 记 Not Runnable/No Pass**；只能记录机制，不得宣称交互达标。
- 配额数值不得并入通用 HTTP RPC 100/15min 桶，也不得因此绕过认证/ACL/审计。

### 5.5 NR-008/009/010 与 conic（[PENDING OWNER]；2026-12-06 未批准，仍为 B1 实施门）

- NR-008（skConstraint 绑定）、NR-009（ConstraintType 全集）、NR-010（skImage
  返回值）未裁决前**不得冻结对应字段**。
- Part Studio §3.6.4 conic 不在 SK 13 函数内；必须显式分类为“后续实体类型 /
  工具派生 / 暂不支持”，不得静默遗漏或伪装成 ellipse/ellipticalArc。
- image 默认 `profileEligible=false`；text 需确定性字形。

### 5.6 其他实施待解项（ADR-MAP-15 §12）

| ID | 项 | 未决时行为 |
|---|---|---|
| B-15-01/X-08 | libslvs GPL | 仅 SaaS worker；on-prem/客户端前替换/ Legal |
| B-15-02/B-15-14 | text 字体/glyph、image 资产管线与 profile 资格 | image 默认无 profile；text 需确定性字形；不冻结字段 |
| B-15-03 | 交互/规模预算（S-4/AT-12） | AT-12 Not Runnable/No Pass |
| B-15-04 | 私有 backend 证据不可核验 | 公开仓只做类别级；私有仓受控证据指针回填 |
| B-15-05 | NR-008/009/010、conic | 裁决前不冻结字段 |
| B-15-06 | FeatureOp envelope（AG4/WP-10） | 无 `opId/baseRevision/idempotency` 前不得宣称完整幂等/undo |
| B-15-07 | X-05 非 invertible 覆写 | A8/A10 不得 PASS |
| B-15-08 | X-11 `strict:false`/无握手 | 关闭或书面续期；capability handshake |
| B-15-09 | SK/Part Studio 规格副本不在公开仓 | schema 冻结前 Owner 副本逐项核对 |
| B-15-10 | `PersistentRefV2{kind:"sketchCurve"}`（OPEN-05） | 未批准前 curve 绑定退化为 owning entity + role |
| B-15-11 | GS/AG3 op-local runtime | 不在 AG1；不得写成已实现 |
| B-15-12/B-15-13 | `legacySolvedSnapshot` 保留/GC、迁移报告规模 | 需保留/压缩/GC 或 Owner 接受增长上限；dry-run 基准 |

### 5.7 本 B0 需要 Owner 的决定

| ID | 决定 | 未批准时默认 |
|---|---|---|
| B0-OD-01 | **批准本文作为实现级 schema/迁移 ADR/附录**（含 `SketchDefinitionV2` 形状、`designHash` 范围、错误码集合）。`nominalSource` 字段**已由 ADR-MAP-15 批准**，不在本文重复审批 | 不写 v2 params/迁移/产品代码 |
| B0-OD-02 | X-05 处置：可逆 op 或正式 HITL+审计 | A8/A10 blocked；不得 PASS |
| B0-OD-03 | X-11 关闭或书面续期（失效 2026-12-31） | v2 写者门不可依赖类型系统；不进入 Phase B 写路径 |
| B0-OD-04 | S-4/AT-12 数值预算（阈值/机器/fixture/seed） | AT-12 Not Runnable/No Pass |
| B0-OD-05 | NR-008/009/010 与 conic 裁决 | 对应字段不得冻结；conic 不得静默遗漏 |
| B0-OD-06 | 私有 BIS schema 放置/版本（additive vs 独立 schema） | 私有 schema 评审前不实施 |
| B0-OD-07 | SK/Part Studio 规格副本逐项核对（B-15-09） | 字段级 schema 不冻结 |
| B0-OD-08 | text 字体/glyph、image 资产管线（B-15-02/14） | image 无 profile；text 仅确定性字形 |
| B0-OD-09 | `PersistentRefV2{kind:"sketchCurve"}` 扩展（B-15-10） | curve 绑定退化为 owning entity + role |
| B0-OD-10 | `legacySolvedSnapshot` 保留/GC 与报告规模（B-15-12/13） | 只读保留；成本未定 |
| B0-OD-11 | FeatureOp envelope 依赖（B-15-06） | 不宣称完整幂等/undo |
| B0-OD-12 | 许可（X-08/Legal） | 保持 blocked；仅 SaaS 专用 worker |

**Owner 2026-12-06 批准矩阵**

| ID | 状态 | 说明 |
|---|---|---|
| B0-OD-01 | **批准** | 本文 B0 schema/迁移设计 |
| B0-OD-02 | 未批准（B1 门） | X-05 处置：可逆 op 或正式 HITL+审计；关闭前 A8/A10 不得 PASS |
| B0-OD-03 | 未批准（B1 门） | X-11 关闭或书面续期（失效 2026-12-31） |
| B0-OD-04 | 未批准（B1 门） | S-4/AT-12 数值预算；未给数值前 AT-12 Not Runnable/No Pass |
| B0-OD-05 | 未批准（B1 门） | NR-008/009/010 与 conic 裁决；裁决前不冻结字段 |
| B0-OD-06 | 未批准（B1 门） | 私有 BIS schema 放置/版本（NAMING 已批 additive 1.0.4；SKETCH 私有评审仍待） |
| B0-OD-07 | 未批准（B1 门） | SK/Part Studio 规格副本逐项核对 |
| B0-OD-08 | 未批准（B1 门） | text 字体/glyph、image 资产管线 |
| B0-OD-09 | 未批准（B1 门） | `PersistentRefV2{kind:"sketchCurve"}` 扩展 |
| B0-OD-10 | 未批准（B1 门） | `legacySolvedSnapshot` 保留/GC 与报告规模 |
| B0-OD-11 | 未批准（B1 门） | FeatureOp envelope（AG4/WP-10）依赖 |
| B0-OD-12 | 未批准/blocked | 许可（X-08/Legal）；保持 blocked |

- 以上均为**实施门**，不是本文档修订的前置；但本文档（B0-OD-01）不批准时，
  不得进入实现。**2026-12-06 更新：B0-OD-01 已批准；其余 B0-OD-02..12 仍未批准，
  继续是 B1 实施门。**
- AIRR/ADR-MAP-15 的批准**不等于**上述任何一项已批准；S-11、G0/G1/G2/G3、Stage 1
  均不因本文改变。**本批准同样不改变上述状态；AIRR-SKETCH §0.4 修订已于
  2026-12-06 生效，其余未决项不因此关闭。**

---

## 6. 测试、真栈与迁移 dry-run 计划

### 6.1 证据规则

- 四级证据：单元 / StandaloneDb / 真栈 e2e / 视觉性能（P1-06）；触碰 iModel/RPC/
  schema/工具事务的改动必须有**真栈**证据；jsdom-only 不宣称完成。
- `scripts/map-harness` 与 shared 参考运行时是**合成参考模型**，PASS 不是产品/
  真栈/Onshape parity/Gate 证据；fixture 不得篡改；未执行 case 不写 PASS/full。
- `needs-review`/`live-required` 项（NR-008/009/010、conic）裁决前不得冻结字段或
  记 full。
- **所有 AT 当前 not-run；AT-12 在 S-4 数值批准前 Not Runnable/No Pass。**

### 6.2 单元/契约（设计用例）

| 组 | 用例 | 关键断言 |
|---|---|---|
| v2 schema | `SketchDefinitionV2`/13 实体/顶点/约束 round-trip | 无 solved 键；参数域/有限性/闭合/资格/ID；失败不发布 ID |
| paramsVersion | 1/2 reader/writer、未知高版本、旧 writer | 新写 2；1 只读；>2 零写；旧 writer 拒绝 |
| solved drop | 注入 `solved*`/`__solved*`/`solve`/整表坐标 | `sketch/legacy-solved-field`；零写；不 passthrough |
| migration classifier | 证据/hash/破坏性编辑/ID 复用/area reorder/split-merge/cross-sketch | 默认 `unsupported`/`legacy-unresolved`；无“当前唯一”路径；resolution 枚举唯一 |
| migration replay | 两候选/零候选/候选随版本变化 | `ambiguous`/`missing` + 重选；不重跑 |
| drag state machine | seq/旧帧/session stale/cancel/commit 校验 | 帧零写；旧帧丢弃；commit 一次 group |
| IR strict | 无 SLVS handle/workplane；约束稳定顺序；seed/tolerances | strict JSON；同 seed 复现；无 modeling Tolerance |
| solve envelope | solved/under/over/failed；ok；conflictRank；solvedHash | `ok` 仅 solved；rank 确定性；fail 无 output |
| under consumability | `valid && outputEligible` 谓词 | under 默认不可消费 |
| accept-as-driven | 显式命令改 driving；conflict IDs 保留 | 求解器不自动翻转；一次 undo |
| inference | 规则正/负；round-trip；抑制键 | origin/group/sourceOp 持久；不重猜 |
| profile eligibility | construction/text/image/projected/开闭/自交/嵌套 | image 默认拒；无 area 猜孔 |
| Tolerance matrix | 10 子族适用/不适用；workspace precision | 弧长/单线距离拒收；量纲不符拒 |
| reference conversion | 单一转换；无 `class:"reference"`；无双存 | JSON 扫描无重复表示 |
| writer gate | mixed-version/capability/unknown-key passthrough | 旧 writer 零写；字段往返不丢 |
| doc version separation | 高 `contractVersion`/`minWriter`/`minReader`；`namingRecordSchemaVersion>1` 但草图无命名记录；试图以 naming 字段作草图代际 | 高契约版本零写/只读；naming 字段只影响命名记录；不得作为草图 schema 门 |
| undo cardinality | 一次动作一个 group；迁移不进 undo | group 数/事件数一致；X-05 blocked |

### 6.3 StandaloneDb / 私有 MS（类别级）

| 组 | 用例 | 关键断言 |
|---|---|---|
| old fixtures | 5 实体/19 约束/arc side/spline/external refs/region index/旧 solved 坐标 | dual-read、legacy-unresolved、无 silent retarget |
| migration proof | preMigrationHash 匹配/不匹配；破坏性编辑；split/merge | 只有 resolution=`unique` 写 v2；否则只读 |
| migration report | 未解析项/候选/重选/回放 | 不批量改写；失败零写 |
| solved-cache | 同 key 命中；design/config/solver/tolerance/seed 变化失效 | 无 stale；cache 可丢弃 |
| drag commit | commit 后冷开/undo；stale base/lease | 一次 group；stale 零写 |
| region refs | `RegionRefV2` exact resolve（sketchId+regionId；signature 仅校验）；split/merge/delete/copy | 0/1/>1 fail-closed；无 area/index |
| external refs | source revision/config/state/entityToSource | 未解析阻断；无旧坐标 fallback |
| worker fault | Slvs worker crash/timeout | 只杀 worker；op fault；last-healthy 不可消费 |
| version gate | 旧 writer/旧 reader/v2 文档；文档门字段与 naming 字段分离 | 只读/拒绝；不 strip；namingRecordSchemaVersion 不参与草图门 |

### 6.4 真栈 e2e（计划；全部 not-run）

| 用例 | 关键断言 | AT |
|---|---|---|
| 13 实体创建/编辑 | 实体/顶点/约束往返；region；undo | AT-15 |
| 拖动 | 帧零写；松开一次 undo；冷开；p95 记录 | AT-15/16/12 |
| accept-as-driven | 显式接受；冲突定位；重解 | AT-15/16 |
| 推断 | origin/group/sourceOp 持久；抑制键；不重猜 | AT-15 |
| 旧文档迁移 | 旧文档可读；未解析重选；无 silent retarget | AT-01/15 |
| region/profile | 构造排除/开闭/自交/嵌套/text/image 负例 | AT-15 |
| under 输出阻断 | 特征/BOM/导出消费 → `solve-not-consumable` | AT-15/16 |
| drag 配额/背压 | 过载 `backpressure`；无饿死；事件循环不阻塞 | AT-12 |
| 冷开/undo/重开 | binding/region/ordered/undo 保持；0 silent retarget | AT-01/15 |
| 单动作单事件（AT-22 前置） | commit/accept/inference 各一个 journaled op/actor | AT-22 |

### 6.5 迁移 dry-run 计划（只读优先）

**Fixture 清单（公开可评审；私有证据只回填类别级结果）**：

1. 简单草图（point/line/circle/arc）；
2. 弧/切点/偏移绑定（nearest-point 一次性重放正例与两候选/零候选负例）；
3. 样条（4 controlPoints → bezier；fitPoints 真源 → fitSpline；periodic/冲突负例）；
4. external refs（数字 entityIds/LubanTopologyId；唯一映射/歧义/缺失）；
5. 旧 solved 坐标 + `SketchSolveStateDto.status="ok"` 且 `dof>0`（必须映射 under）；
6. region 面积下标（loop 重排/对称 spline 签名碰撞）；
7. 未知高版本/旧 writer/v2 文档（零写/拒绝）；
8. 删除最高 ID 后复用（旧绑定 stale，不改指）；
9. 破坏性编辑（split/merge 无 lineage → ambiguous）；
10. copy/fork/import（显式映射；不得跨文档隐式解析）。

**步骤**：

```text
1. 对 fixture 克隆执行只读 classifier（不写任何文档）
2. 生成结构化报告：legacyKind/legacyKey/sketchId/sketchRevision/paramsVersion/
   preMigrationHash/preMigrationRevision/extractorVersion/resolution/evidenceHash/
   migrationId/candidateSet/reselectActions
3. 断言：只有唯一证据的项 resolution=`unique`；其余 `ambiguous`/`missing`/
   `unsupported`；旧 params 字节不变；无 v2 design
4. 在 StandaloneDb 测试文档上 apply（带 backup/checkpoint）：
   - `unique` 项写 v2 design，且无 solved 键
   - 非 `unique` 项保留 legacy 只读并要求重选
   - 迁移报告可回放；同一 migrationId 幂等
5. 冷开/undo/redo：ID/binding/region/ordered 保持；0 silent retarget
6. 回滚演练：关闭 sketchV2/paramsV2 写；v2 记录只读；旧 reader 可读；
   不做 schema downgrade；报告可回放
7. 规模/成本记录：旧快照保留、报告体积（AT-12；未批准数值前 Not Runnable）
```

- 任何一步失败：零写、旧文档只读、报告可回放；不得批量改写或“修复”断言放水。
- dry-run 报告和 fixture 必须记录 SHA-256/生成规则/预期结果；不得篡改
  `expectedOutcome`。

### 6.6 回滚演练（必须）

- 关闭 v2 写 → 旧 reader 只读 → v2 记录只读 → 迁移报告回放 → 旧文档原字段未变。
- 不做 schema downgrade；不把 v2 展开回旧 int/area 索引；失败可恢复。
- 部署回滚验证写者门：旧 build 不得服务 v2 文档。

### 6.7 本域不新增 native/GPL/许可面

- 本文只做草图 v2 schema、solver-neutral IR、迁移与测试计划的 docs 设计；不新增
  native 接口、不编译/分发 native 库、不改 `SolidKernel.h`/求解器二进制。
- 不新增 GPL/libslvs 交付面；X-08 仍 blocked；on-prem/客户端交付前必须替换绳墨或
  取得独立 Legal 结论；本文不构成许可结论或 SBOM 变更。
- 不接线 ACIS/TrueForm/STEP/healing/OCCT 等受限能力；ACIS 仅 Modeler+Polyhedra
  的既有边界不变；许可项保持 blocked（P0-09）。

---

## 7. 发布与证据边界

- **不 release**。实现/发布前置：B0-OD-01 Owner 批准（**2026-12-06 已完成**）+
  私有仓 schema/迁移评审 + X-05/X-11 处置 + X-08 许可边界 + S-4/AT-12 数值
  （或明确 Not Runnable）+ NR-008/009/010/conic 裁决 + shared→backend→web 配对版本
  + `interfaceVersion` bump 与 `contract-freeze.json` 同 PR + 真栈/StandaloneDb
  证据 + 回滚演练。B0-OD-01 批准不满足其余任何一项。
- `LubanFeatureRpcInterface` 设计时点 1.87.0；2026-12-07 R1 后当前 **1.88.0**
  （ADR-MAP-16 DRAFT）；版本列车由 CCB 统一；
  禁止单独 `--update` 掩盖未配对变更。
- **证据边界**：
  - AIRR/ADR-MAP-15 的 Owner 批准不等于本设计、schema/native/许可或实现已批准；
  - `run-sketch.mjs`/map-harness 是合成参考模型，不是产品/真栈/Gate 证据；
  - 私有 backend 证据只能以受控指针回填类别级结果，不写路径/native 证据；
  - 所有 AT 仍 not-run；AT-12 Not Runnable（S-4 未批准）。
- **不宣称**：不宣称 13 实体/约束全表/拖动/诊断/推断/Region/SketchOutput/Solver
  worker 已实现；不宣称 libslvs 合规、绳墨可用、on-prem 可交付；不宣称 Onshape
  parity、S-11、G0/G1/G2/G3/Stage 1 关闭或 release。

### 7.1 B1 shared 契约第一切片（B1-SKETCH-SHARED；2026-12-07；shared-only）

> 状态：**shared 契约切片已实现并通过 shared 单测/lint/build；不是产品写路径、
> backend/BIS、native、RPC、求解器 worker、拖动、迁移、真栈或 release/Gate 证据。**
> 入口：`luban-cad/packages/shared/src/modeling/sketch-ir.ts`（既有 B-03b 模块的
> additive/硬化）；测试：`sketch-v2.test.ts` + 既有 `sketch-ir.test.ts`。

**已实现（contract/parser only）**

| 切片 | 行为 |
|---|---|
| `parseSketchDefinitionV2` / `validateSketchDefinitionV2` | 行级 `paramsVersion:2` 唯一；拒绝行内 `schemaVersion`/`namingRecordSchemaVersion`；v2 plane `PersistentRefV2`（全 pinned scope）+ required `resolvedFrame`；vertex 要求 canonical `lbid_` ID 与设计时 `nominal`；entity/profileEligible/class 校验；solved/positional/backend-handle 键 `sketch/legacy-solved-field` 等 fail-closed；未知高版本 `PARAMS_VERSION_UNSUPPORTED` |
| v2 外部引用/绑定 | `source` 只接受 `QuerySpecV2`（queryVersion:2）或 `PersistentRefV2`（refVersion:2）；`sourceRevision`/`sourceConfig`/`resolutionState`/`entityToSource`；external constraint binding 只接受 `{kind:"external", ref:PersistentRefV2}`，旧 `externalRefId`/双形态拒绝 |
| `readSketchParams` / `classifySketchParamsVersion` / `createLegacySolvedSnapshot` | 只读 dual-read：v1/缺省 → 深冻结 `legacySolvedSnapshot`（不解释 authored/solved、不分配 ID、不迁移）；v2 → 严格设计；未知高版本零写 |
| `planSketchV2Write` | 文档门只用 `contractVersion`/`minWriterContractVersion`/`minReaderContractVersion` + 行级 `paramsVersion`；`namingRecordSchemaVersion` 不参与；稳定码 `PARAMS_VERSION_UNSUPPORTED`/`CONTRACT_WRITER_TOO_OLD`/`sketch/high-version`；成功只返回同事务写计划 |
| `SketchSolveResult` | `ok:true` 仅 solved；under 默认 `outputEligible=false`；over/failed 不生成 `SketchOutput`；无 `conflict` status；容差统一为 `solverLengthTolerance`/`solverAngleTolerance`；`modelingToleranceDigest` 仅审计且**不进 `solvedHash`** |
| `parseSolverNeutralSketchIR` | 严格 IR：seed/budget/`solverLengthTolerance`/`solverAngleTolerance`；拒绝 modeling `Tolerance`、未限定 `tolerance`、libslvs/workplane/handle 与 solved 表；`canonicalSolverNeutralConstraintOrder` 提供 `(kind,id)` 确定性顺序 |
| `matchSketchOutputRegionRef` | `RegionRefV2` 只做 matcher：exact `sketchId+regionId`，signature 仅一致性校验；无 area/index/nearest/bbox 回退；RegionId 仍由命名服务分配 |
| `SKETCH_B1_IMPLEMENTATION_GATES` | 显式标记 X-05/X-11 blocked、S-4/AT-12 notRunnable、NR-008/009/010/conic pending、A8/A10 blocked；本切片未实现可逆 op/HITL/拖动/推断 commit |

**验证（B1-SKETCH-FIX3 时点；当前 B1-SKETCH-FIX4 值见 §7.5；shared 契约自检，不是产品/真栈证据）**

- `@luban-cad/shared`：**46 test files / 1574 tests PASS**；`sketch-ir.test.ts` 45、
  `sketch-v2.test.ts` **60**；`src/modeling` **34 files / 1229 tests**。
  B1-SKETCH-SHARED/FIX 旧计数（1203/1204/1216、1561、47）为历史时点；FIX3 新增
  3 例。`sketch-v2.test.ts` 已纳入 `tsconfig.test.json`；`tsc` build PASS；
  `eslint` 0 errors/0 warnings。
- modeling freeze：**33 modules**，
  `sha256:4f3139efbb7c800ad894087f3ea66d096bf91a51cd8a16afbd2597247fb58a9b`
  （manifest 文件 SHA-256 `a75dce1ed986038f05fe5f918abdd81e647e1cbe6fbfb1c4cd66cbcc519ac217`）；
  contract bundle 文件 SHA-256 `a55983d7c03b23d965e9d06226191d252ad0d15127bc86e86eaee9488445e8b2`
  （`source.dirty=true`；`--mode ci` PASS；release 仍被拒）。
- RPC freeze 未变：`LubanFeatureRpcInterface 1.87.0` / `LubanRpcInterface 1.1.0` /
  IPC 1.1.0；root/modeling/sketch-ir runtime exports **721/699/67**（记录时点，不是
  冻结基线）。

**仍未做（保持 B1 门/阻塞）**

- 未改 RPC 版本/`interfaceVersion`、backend/BIS schema、native、editor/viewer/web；
  未实现 solver worker/求解、拖动会话、推断 commit、HITL/可逆 op、迁移执行、
  StandaloneDb fixture、真栈 e2e、发布或任一 Gate。
- X-05（A8/A10 不得 PASS）、X-11、S-4/AT-12（Not Runnable/No Pass）、
  NR-008/009/010、conic、私有 schema/迁移评审、FeatureOp envelope 等仍未关闭。
- `SketchSolveResult` 容差字段改名是本切片内的 shared 契约硬化；无仓外消费者，
  RPC wire 未动；若未来 backend/web 消费需按 shared→backend→web 配对发布。

### 7.2 B1-SKETCH-FIX（2026-12-07；shared-only，关闭 B1-SKETCH-REVIEW 3 P1 + 关键 P2）

| 复核项 | 关闭行为 |
|---|---|
| P1-1 派生 solved state | forbidden-field 扫描按 camel/snake/kebab/大小写/前导下划线归一化 token 分类；`solve`/`solved`/`solution`/`solveResult`/`solveState`/`warmStart` 任意深度命中即拒绝；`solverId` 等合法配置字段保留；parser 返回 own-data 净化副本 |
| P1-2 handle 变体 | `libslvs*`/`slvs*`、`kernelHandle`/`kernelId`、`workplane` 变体、`session*`、`*Handle` 统一 `sketch/backend-specific-handle`（design/IR geometry/binding） |
| P1-3 旧 ref/双形态 | v2 plane `ref`+legacy `reference` 拒绝；binding 同级/内部 `ref`+`externalRefId` 双形态拒绝；v2 externalRef `entityIds`/`LubanTopologyId`/`externalRefId` 拒绝且不保留 |
| P2 solve evidence | `solved`/`underConstrained` 不得携带非空 failed/redundant/conflictRank；冲突证据只属于 over/failed |
| P2 writer gate | `planSketchV2Write.paramsVersion` 必填；null/undefined 不再默认 2，返回 `sketch/invalid-envelope` |
| P2 IDs/引用 | v2 entity `curveIds`/`vertexIds` 必须 canonical `lbid_` 且 vertexIds 集合与 owned vertices 一致；IR bindings/initialParams/anchorVertices/draggedSet 必须引用 IR 内实体/顶点 |
| P2 output scope | `SketchOutput.scope` 必填（fully pinned `PersistedRefScope`）；RegionRef 跨 document/workspace 匹配 fail-closed |
| P2 类型门 | `sketch-v2.test.ts` 纳入 `tsconfig.test.json`；`src/modeling` 1203→1204 文档漂移修正 |

边界不变：未实现 solver/拖动/迁移/真栈/发布；未改 RPC/backend/native/editor/web；
不宣称 Gate、性能或格式冻结。

### 7.3 B1-SKETCH-FIX3（2026-12-07；shared-only TDD，关闭 3 P2）

| 复核项 | 关闭行为 |
|---|---|
| P2 v1 vertexIds 兼容 | `SketchEntityBase.vertexIds` 恢复 optional（v1 legacy rows 不持久化该列表）；required 校验只在 v2 parser（`validateSketchEntity` 新增 `requireVertexIds` option，仅 `parseSketchDefinitionV2` 传 true）；v2 双向集合校验保留，v1 仅在显式携带列表时做一致性检查 |
| P2 non-own-data 短路 | `pushNonOwnDataDiagnostic` 命中 own accessor/稀疏洞/class instance 等立即 early-return 稳定诊断；entity/constraint/definition(v1+v2)/IR/output/externalRef parser 在读取任何字段前返回，getter 调用 0 次，不会二次读取或抛错 |
| P2 嵌套标量白名单 | 2D point（geometry start/end/center/points、text/image placement 角点、vertex nominal）只允许 x/y；solver frame 3D 向量只允许 x/y/z；`Quantity.nominal` 只允许 value/unit/dimension，`dimension` 只允许 length/angle；未知键 `sketch/invalid-envelope` fail-closed |

边界不变：未实现 solver/backend/native/迁移/真栈/发布；未改 RPC/editor/viewer/web；
不宣称 Gate、性能或格式冻结。

### 7.4 B1-SKETCH-BACKEND-SERVICE（私有 backend 服务层第一切片；2026-12-07；StandaloneDb-only）

> 状态：**私有 modeling-server 的草图设计服务第一切片已实现并通过 backend 定向
> 测试/类型检查/build。不是产品写路径、BIS schema/迁移、v2 持久化、solver/native、
> RPC、拖动、迁移执行、真栈或 release/Gate 证据。** 本切片只在私有仓做类别级
> 说明；公开仓不写路径、密钥或 native 证据。

**已实现（服务层，无持久化）**

| 切片 | 行为 |
|---|---|
| legacy 只读 | 旧 `Sketch.params`（v1）整体读取为 deep-frozen `legacySolvedSnapshot`；solved 键不解释/不重命名/不 strip、不分配身份、读零写；`paramsVersion>2` 零写；v2 design 出现在 legacy params 中按双存储形态 fail-closed |
| v2 写计划 | shared 严格 parser 解析 `SketchDefinitionV2`；计划包含 `paramsVersion=2`、fully pinned scope、identity 需求（显式 `allocation:"deferred-to-naming-service"`、`allocatedHere:false`）、`RegionRefV2`（scope/sketchId/paramsVersion/revision 校验）、只读 `legacySolvedSnapshot`、`planSketchV2Write` 文档/写者版本计划、FeatureOp envelope 占位（`B-15-06`；不批准真实 opId/baseRevision/idempotencyKey）；未知高版本/旧 writer/solved 键/双形态/未批准字段稳定码零写；计划固定 `committable:false`、`writePlanOnly:true`、`persistenceImplemented:false` |
| 版本/格式门 | 默认 1.0.3 不写 v2；v2 仅 `NAMING_V2_ENABLED`/显式 `paramsV2` 且检测到兼容 `SketchDesign` 格式时进入计划；1.0.4 当前无该类，真实库上返回 `SKETCH_V2_FORMAT_UNAVAILABLE`；本切片不新增 schema 类、不持久化 v2 |
| 只读 IR | shared `parseSolverNeutralSketchIR` 严格解析并 deep-freeze；不 import/调用 solver；`solverLengthTolerance`/`solverAngleTolerance` 与 audit-only `modelingToleranceDigest` 分离；modeling/未限定 Tolerance fail-closed |
| 消费谓词 | 仅 `validity.valid && validity.outputEligible` 可消费；under 默认 blocked；over/failed 不可消费 |
| 显式 gates | X-05/X-11 blocked、S-4/AT-12 Not Runnable、NR-008/009/010/conic pending、A8/A10 blocked 且不 PASS；drag/inference/accept-as-driven/conic/solver 等能力在写前拒绝 |

**验证（backend 定向；不是 shared 基线/真栈/Gate 证据）**

- 新增服务层 **14 tests PASS**（StandaloneDb 1.0.3/1.0.4、legacy deep-freeze/零写、
  v2 parse/plan、solved 禁入、under/outputEligible、unknown high、旧 writer、
  双形态、conic、X-05 gate、失败零写）。
- backend `tsc`/`npm run build` PASS；changed-files eslint 0/0；package.json /
  pnpm-lock 未改；未跑全量/真栈；未接 RPC。

**仍未做（保持 B1 门；§7.6 后更新）**

- `SketchDesign`/`SketchSolveReceipt`/`SketchOutputRecord` schema 类与迁移执行
  已由 §7.6 的 M3 切片实现（StandaloneDb-only）；**私有 schema/迁移正式评审、
  已存 v2 文档的产品 dual-read、solver worker/求解/拖动/推断/accept-as-driven、
  RPC/UI 接线与 paired release、真栈 e2e/AT 证据仍未做**。
- X-05（A8/A10 不得 PASS）、X-11、S-4/AT-12（Not Runnable/No Pass）、
  NR-008/009/010/conic、FeatureOp envelope（B-15-06）仍未关闭。
- **不宣称** solver/native/拖动/迁移/RPC/发布/Gate 变化。

### 7.5 B1-SKETCH-FIX4（G6-FIX，2026-12-07；shared-only TDD，关闭 B1-SKETCH-REVIEW 的 legacy snapshot P1）

> 状态：**shared 契约切片修复已实现并通过 shared 单测/lint/build；不是产品写
> 路径、backend/BIS、native、RPC、solver、迁移、真栈或 release/Gate 证据。**

| 复核项 | 关闭行为 |
|---|---|
| P1 legacy `__proto__` 污染/哈希不一致 | `deepFreezeClone` 改为严格 own-data 克隆：对象用 `Object.create(null)`，每个 key 经 `Object.defineProperty` 写入，own `__proto__` 保持 own data（不触发原型 setter）；`constructor`/`prototype` 同样保留为 own data；`sourceParamsHash` 与 `snapshot` 均由同一冻结副本经 canonical JSON 生成，不再出现 hash 含键而快照丢键/原型被改写 |
| P1 严格 JSON-like | 只复制 own enumerable data key；own accessor 不调用（0 getter）；稀疏数组/hole、`undefined`、非有限数、function/symbol/bigint、非 plain（Date/Map/class instance）、循环/共享引用均以稳定 `sketch/invalid-value` 拒绝（`details.reason` = `nonOwnDataField`/`undefinedValue`/`nonFiniteNumber`/`unsupportedType`/`cycle`）；顶层非对象仍 `sketch/invalid-envelope` |
| P2 hash 说明 | `sourceParamsHash` 明确为 `legacy-params-v1:` + 64-bit FNV-1a canonical digest（非密码学、非防篡改，仅迁移对照/回滚 pin）；算法未变、未版本化改名，不破坏既有 cache/fixture |
| 测试 | 新增 4 例：顶层/嵌套 own `__proto__`、`constructor`/`prototype`、稀疏/undefined、循环/accessor（0 getter）/Date；断言 own key 保留、null prototype、深冻结、`sourceParamsHash` 与 snapshot canonical 一致、`Object.prototype` 未污染 |

**验证（B1-SKETCH-FIX4/G6-FIX 后；shared 契约自检，不是产品/真栈证据）**

- `@luban-cad/shared`：**46 test files / 1578 tests PASS**；`sketch-ir.test.ts` 45、
  `sketch-v2.test.ts` **64**；`src/modeling` **34 files / 1233 tests**。FIX3 的
  1574/1229/60 为上一时点；FIX4 新增 4 例。`tsc` build PASS；`eslint` 0/0。
- modeling freeze：**33 modules**，
  `sha256:c62d1a58f9e48b369ef402536b2711250abf488f45ddfc081ae58ac487ce9ff6`
  （manifest 文件 SHA-256 `db9f3537b64c0d407b2fce6529bf56fb771f43669d893dde56475a36359647fa`）；
  contract bundle 文件 SHA-256 `a59829b6b646e3bee6661319814d16b8dcab661ba143bc6ba3a8ee2d246033314e`
  （source `728ae63aab99949b75da5d105785ab3084b755c3` clean；
  `--mode ci`/`--mode release` PASS；clean commit 未 push/未 release；工作树时点
  `773fa42f…`/dirty 为历史）。
- RPC freeze 未变：`LubanFeatureRpcInterface 1.87.0` / `LubanRpcInterface 1.1.0` /
  IPC 1.1.0；root/modeling/sketch-ir runtime exports **721/699/67** 未变（记录时点，
  不是冻结基线）。
- 边界：未改 RPC/backend/native/editor/viewer/web；未实现 solver/拖动/迁移执行/
  StandaloneDb fixture/真栈/发布；不宣称任一 Gate 或格式冻结。

### 7.6 B1-SKETCH-BIS-MIGRATION（M3，2026-12-07；私有 backend，StandaloneDb-only TDD）

> 状态：**私有 modeling-server 的 M3 草图 BIS 数据迁移切片已实现并通过定向
> StandaloneDb 测试/类型检查/build。不是产品写路径、solver/native、RPC/UI、真栈、
> release 或 Gate 证据。** 公开仓只记录类别级事实；不写私有路径、密钥或 native 证据。

**1.0.4 additive schema（公开可复核形状）**

| 项 | 内容 |
|---|---|
| `Sketch` 行级 nullable 标记 | `sketchId`、`paramsVersion`、`sketchRevision`、`designHash`、`lastReceiptId`；1/缺省=legacy，2=SketchDesign 单权威，>2 fail-closed |
| `SketchDesign`（UniqueAspect） | `paramsVersion`、`sketchRevision`、`designHash`、`definitionJson`（`SketchDefinitionV2` canonical JSON）、`planeJson`、`unitSystemJson`、`updatedAt`、`updatedBy`；禁止 solved/派生几何 |
| `SketchSolveReceipt`（UniqueAspect，cache） | receipt/sketch/revision/designHash/status/dof/solverId/Version/solver tolerances/seed/solvedHash/envelopeValid/createdAt；M3 不写 |
| `SketchOutputRecord`（UniqueAspect，cache） | output/sketch/revision/designHash/outputEligible/outputHash/extractorVersion/artifactLocator/createdAt；M3 不写 |
| 关系 | `SketchOwnsSketchDesign`、`SketchOwnsSolveReceipt`、`SketchOwnsOutputRecord`（ElementOwnsUniqueAspect） |
| 版本门 | 1.0.3 XML 逐字不变；1.0.4 required classes 增加三个 sketch 类；schema>1.0.4、1.0.4 缺类/行标记、行级 `paramsVersion>2` 均 fail-closed/零写；三者均为 aspect，无新 CodeSpec |

**迁移规则（M3）**

- 旧 `Sketch.params` 保持**原字节只读** `legacySolvedSnapshot`；`SketchDesign`
  只含设计事实，`migration.sourceParamsHash` 指向旧快照；不解释 solved、不重命名/
  strip、不写派生坐标。
- 只迁移可验证的 plane/entities/constraints：v1 point/line/circle/arc/spline→v2
  `point/line/circle/arc/bezier`；显式结构引用（`{entity,part}`/`{origin:true}`/
  point 实体/`handle` 控制点）映射为持久 vertex/entity/origin binding；16 类手工
  约束子集与 `radius/diameter/angle` 尺寸子族；**`distance` 因 unsigned
  `minimumDistance` 契约刻意保持 unresolved，不迁移、不猜符号**；**>2 coincident
  也保持 unresolved**（不折叠/不按 area/index/nearest 猜）；其余（length/offset/
  mirror/slotWidth/expression/slotMode/裸实体最近点）保持 unresolved。
- 身份：NamingService 在写事务内分配 canonical `lbid_`；Sketch/plane/
  featureInstance/entity/vertex/constraint 为文档作用域 `NamedRecord`（含 parent）；
  旧 local int 只作 `LegacyNameMapping.sketchLocalInt`/报告，不进入 v2 身份；
  **constraint local-int 映射已按此规则实现/验证**（不把 local int 升为 canonical
  身份）；**不分配 region 身份**（region 是派生输出）。
- 不可验证（externalRefs、projected、表达式、未知/不支持 kind、缺几何、重复
  local id、plane 退化、`planeZ≠0` 且无 plane）→ `unsupported`/`ambiguous`/
  `missing` + legacy 只读；**不按 area/index/nearest/bbox 猜**。
- 迁移标注：实体/顶点 `nominalSource:"legacySolvedSnapshot"`（ADR-MAP-15 §4.5）；
  不声称 authored；image 不在 legacy 可迁移 kind 内（v2 image 默认
  `profileEligible=false` 由 shared contract 保持）。
- apply：显式 `sketchV2:true`/CLI `--sketch-v2`；1.0.3/产品默认不迁移。sketch
  阶段单事务（NamingService 分配 + SketchDesign aspect + 行级 marker +
  LegacyNameMapping + operation receipt）失败 abandon 零写；幂等；dry-run/verify
  只读；CLI 复用 G7 的备份/manifest/staging 原子替换/rollback。**整个
  `applyLubanCad104Migration` 顺序执行 schema/version/naming/params/sketch，
  不是跨阶段 all-or-nothing；CLI staging/backup 为缓解（§7.7）**。旧 legacy writer（含
  `PartStudioMigration` 旧路径）对 v2 行 fail-closed（不覆写快照）；
  `PartStudioMigration` 另拒 v2 sketch/空 params。
- verify：schema/类/行标记；SketchDesign canonical `designHash`、严格
  `parseSketchDefinitionV2`、`sourceParamsHash` 与旧 params 快照一致；NamedRecord
  active/parent；v2 cache 的 designHash/revision 一致；显式 `sketchV2` 时无可迁移
  legacy 行（未解析行允许 legacy 只读）。

**验证（私有 backend 定向；不是 shared 基线/真栈/Gate 证据）**

- 新增 M3 定向 **35 tests PASS**（feature 29：schema/1.0.3→1.0.4 inspection/
  design facts/identity/region-absent/损坏/高版本/X-05 gates/dry-run 零写/
  apply/verify/幂等/失败零写/1.0.4 service integration；CLI 6：`--sketch-v2`
  dry-run/apply/verify/rollback/retry/blocked 零写）。
- 定向回归 **7 files / 100 tests PASS**（含既有 104 迁移、schema、NAMING、
  SketchDesignService、G7 CLI）；backend `tsc`/`npm run build` PASS；changed-files
  eslint 0；package.json/pnpm-lock 未改；未跑全量/真栈。
- **仍未做（保持 B1 门）**：solver/solver worker、拖动/推断/accept-as-driven、
  native、RPC/UI、已存 v2 产品 dual-read、region/SketchOutput 生成、真栈 e2e、
  paired release、私有 schema/迁移正式评审、FeatureOp envelope；X-05/X-11/
  S-4/AT-12/NR-008/009/010/conic 仍未关闭（A8/A10 不 PASS；AT-12 Not Runnable）。
- **不宣称** solver/native/拖动/迁移完成/RPC/发布/Gate 变化；M3 的 StandaloneDb
  证据不等于产品/真栈/私有 schema 评审结论。

### 7.7 DOCS-FINAL3 复核：M3 修正、兼容决定与原子性残余（2026-12-07；不关闭）

> 本节记录 2026-12-07 DOCS-FINAL3 复核的事实修正与 OPEN 项，不改 B0 批准/实现边界。
> **状态更新（2026-12-07 DOCS-X31）**：本节下方 X-30 OPEN 与原子性残余已由 §7.8
> 收口——X-30 定为 recreate-only、X-31 关闭、X-32 登记；下方原文保留为
> DOCS-FINAL3 历史时点。

- **M3 修正（原文档过宽已收窄）**：
  - `>2 coincident` 保持 unresolved（不合并/不猜）；`distance` 因 unsigned
    `minimumDistance` 契约刻意 unresolved；不再声称迁移 `distance`。
  - constraint local-int 映射按 `LegacyNameMapping.sketchLocalInt` 规则实现；
    local int 不进入 canonical v2 身份。
  - 旧 legacy writer fail-closed 已扩展到 `PartStudioMigration`；其另拒 v2
    sketch/空 params。
  - malformed externalRefs fail、paramsVersion 0/负值 blocked、多个
    `SketchDesign` aspect blocked、required relationships、no workspace fallback
    已由 backend 定向测试覆盖（StandaloneDb-only；非真栈）。
- **pre-M3 1.0.4 文档兼容（OPEN Owner/ADR）**：在 M3 sketch 类折入 1.0.4 之前
  创建的 1.0.4 文档现以稳定码 `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；无
  in-place repair 路径。OPEN 决定：仅 recreate-only，还是未来提供 repair
  migration；登记 `EXCEPTIONS.md` X-30。未决前不得宣称兼容/已修复/已关闭。
- **直接服务原子性残余**：`applyLubanCad104Migration` 顺序执行 schema/version/
  naming/params/sketch，不是跨阶段 all-or-nothing；CLI staging/backup 是当前
  缓解。不得宣称跨阶段全有或全无。
- 仍不发布、不宣称 artifact 1.88/真栈/Gate/Stage；solver/native/RPC/UI 未做。

### 7.8 2026-12-07 决策收口（X-30 recreate-only / X-31 gate / X-32 原子性）

> 本节只记录已做出的决定与残余边界，不改 B0 批准、数据迁移实现或 Gate。

- **X-30（DECIDED：recreate-only，Owner directive 2026-12-07）**：pre-M3 1.0.4
  文档继续以稳定码 `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；**不构建 in-place
  repair migration**。Owner 指令：架构/技术路线定稿前，demo 数据无需保留（可
  重建）。旧文档需重新创建；本决定不是“兼容已修复”，不改变 Gate/release。
  M3 迁移/验证代码与错误码保持不变（本次无代码改动）。
- **X-31（已关闭，2026-12-07）**：新增独立 validator freeze gate
  `scripts/check-rpc-validator-freeze.mjs` + `docs/architecture/rpc-validator-freeze.json`
  + `scripts/check-rpc-validator-freeze.test.mjs`，冻结
  `luban-cad/packages/shared/src/rpc/v2-fields.ts` 的完整模块 token 流（导出声明
  + 内部函数体；注释/空白忽略），并进入 CI `unit` job。未改
  `contract-freeze.json`/contract bundle/schema 语义，RPC 1.88.0 不变。残余：
  委托依赖模块（`identity-v2`/`params-envelope` 等）的语义仍由 modeling 导出面
  冻结与单测覆盖；本 gate 不是 release/Gate 证据。
- **直接服务原子性（X-32 ACCEPTED RESIDUAL，2026-12-07）**：
  `applyLubanCad104Migration` 直接服务调用顺序执行 schema/version/naming/params/
  sketch，**不是跨阶段 all-or-nothing**；失败可能留下已提交的前序阶段。**支持
  路径仅为维护 CLI/staged**（`--apply --backup`：备份 + manifest + staging 原子
  替换；失败目标零写）。直接调用服务 API 不在支持范围；本次不做代码改动。
  不得宣称跨阶段全有或全无。
- 未 commit/push/release；solver/native/RPC/UI/真栈未做；Gate/Stage 不变。

---

## 8. 参考（公开）

- `docs/architecture/AIRR-AG1-SKETCH-2026-12-06.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md`
- `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-04-parameter-units-expression-tolerance-DRAFT.md`
- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`
- `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`
- `docs/architecture/AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`
- `docs/architecture/EXCEPTIONS.md`（X-05/X-08/X-11/X-30/X-31/X-32）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/DEVELOPMENT-RULES.md`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（设计时点 1.87.0；
  2026-12-07 R1 后当前 1.88.0；本设计不改该文件）
- `scripts/map-harness/corpus/sketch/domain.json`（77 合成参考 cases，不是产品证据）

---

*本文原为 B0-SKETCH 的 schema/迁移设计草案（DRAFT / PENDING OWNER）；2026-12-06
Owner 已批准 B0-OD-01（B0 schema/迁移设计），AIRR-SKETCH §0.4 修订生效。批准不等于
独立 ARB/Security/Legal、格式冻结、实现完成、release 或 Gate；X-05/X-11/S-4/AT-12/
NR-008/009/010/conic 与许可项仍为 B1 实施门/blocked。2026-12-07 B1 shared 契约
第一切片（§7.1）、backend 服务层切片（§7.4）与 M3 草图 BIS 迁移切片（§7.6，
StandaloneDb-only）已实现；B1 产品写路径/solver/native/RPC/真栈仍未启动。*
