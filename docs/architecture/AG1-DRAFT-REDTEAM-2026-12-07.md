# AG1 三份 DRAFT 红队评审（2026-12-07）

> **状态：REVIEW ONLY。不是批准，不是 AIRR/ADR，不是接口冻结，不是 Gate 证据，不是安全/许可结论。**
> 日期：2026-12-07
> 审查对象：
> 1. `docs/architecture/SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md`
> 2. `docs/architecture/DECISION-PACKAGE-QUERY-GS-MANIFEST-2026-12-07-DRAFT.md`
> 3. `docs/architecture/AIRR-ASSEMBLY-MATE-01-2026-12-07-DRAFT.md`
>
> 对照实施状态：`docs/architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md`、
> `docs/architecture/EXCEPTIONS.md`（X-07 残余）、`docs/architecture/INTERFACE-FREEZE-MATRIX.md`。
>
> **现行 Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release。**
> 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。

---

## 0. 范围、方法、严重度与明确不宣称

### 0.1 范围

本评审只回答一个问题：**这三份 DRAFT 是否已经具备成为 Owner 决策/接口/存储/阶段授权的前置条件？**
审查重点是难以逆转的单行道：已存储契约、身份/引用语义、迁移、求解器边界、事务/写回权威、
undo/协同、Query 存储、GS 协议、manifest hash/握手、装配/BOM 身份。

### 0.2 方法

1. 完整阅读三份 DRAFT 与 `AG1-RPC-V2-WRITE-STATUS-2026-12-07.md`、`EXCEPTIONS.md`。
2. 逐条对照 Owner 已批准的 ADR：ADR-MAP-01/02/03/05/06/07/08/09/12/15（以及 DRAFT/未签的
   ADR-MAP-16、ADR-G0-08、ADR-G0-15、ADR-G2-01、ADR-G2-06、FEATURE-MANIFEST-V0）；
3. 对照公开代码事实：`luban-cad/packages/shared/src/{rpc,modeling}`、`apps/web` 的
   workspace/rpc-v2 gate、`docs/parity` registry、`docs/architecture/contract-freeze.json`；
4. 用只读脚本核对 registry 行数、`paramsVersion`、`LubanFeatureType` 数量、shared semver、
   artifact 版本声明；
5. 检查三份 DRAFT 之间的交叉一致性，以及 DRAFT 与已批准 ADR 的阶段/权限/事实源冲突。

未运行真实栈、未打开私有仓、未修改任何产品代码或 DRAFT。

### 0.3 明确不宣称

- 本评审**不批准**任何 DRAFT、选项、schema、RPC、manifest、迁移或装配切片。
- 本评审**不是**独立 ARB/Security/Legal 意见；不代表 Owner 已作任何选择。
- 本评审**不宣称**任何测试通过、真栈通过、迁移可执行、性能达标或 Gate 状态变化。
- 本评审**不宣称**私有 `luban-backend`/modeling-server 的实现事实；私有事实只按公开文档的
  类别级引用处理。
- 本评审**不宣称**发现全部问题；未运行/不可核验项见 §4。

### 0.4 严重度定义

| 级别 | 含义 | Owner 决策影响 |
|---|---|---|
| **Critical** | 与已批准 ADR/阶段门直接冲突，或会把错误契约/第二事实源/错误身份冻结进存储；按现状不可批准 | 阻塞；必须先裁决 |
| **High** | 重要契约/安全/事务缺口，或单行道风险；不修会在实现后产生迁移/返工 | 原则上阻塞；至少必须列条件 |
| **Medium** | 需要在实现/评审前明确，但有可回退的修正路径 | 可带条件推进 |
| **Low** | 措辞、命名、证据可核验性或低风险一致性问题 | 不阻塞 |

### 0.5 结论摘要

- **Critical 8 条，High 11 条，Medium 12 条，Low 4 条，合计 35 条。**
- 三份 DRAFT 都正确写了“不是批准/不是实现授权”，这一点是好的；问题在于**推荐动作、DTO
  形状、阶段假设**已经足以影响后续冻结。
- `AIRR-ASSEMBLY-MATE-01` **没有**声称 Assembly 范围已获批；它明确是 DRAFT 且把
  ADR-G0-08 §2.3 列为 OD-15。但它**没有**处理已批准 ADR-MAP-03 §2.6 与 ADR-MAP-12 §2.1
  的 **AG6 阶段门**，且 D-A/D-B 仍建议批准包含 Fastened Mate UI 的首切片。
- `DECISION-PACKAGE` 的 Q7-A **没有**偷偷把 `resolveQuerySpec` 当成已批准；它明确写了
  Q-7 未批准、需要新 ADR。但它仍需显式处理 ADR-MAP-16 的“不新增方法”非目标、以及
  sourceToken/journalSeq 的实现前置。
- `SKETCH-V2` 对 M3 现状的描述大体准确，但 P2 的“特征仍用 legacy output”与
  `sketchRevision` 的单调性/undo 语义是最危险的两处。

**Top 5 单行道风险**

1. **装配阶段门**：在 AG6 之前落地 Assembly tab/occurrence/Fastened Mate/BIS schema，绕开
   ADR-MAP-03/12 的 AG6 顺序与 ADR-G0-08 的 Mate UI 前置（C01）。
2. **装配身份/DTO 冻结**：`assemblyId` 可回退到非 NamingService 分配，且 DTO 与已存在的
   shared `assemblyScope`/`path`/`initialPlacement` 形态不一致（C02/C04）。
3. **草图输出第二事实源**：v2 设计已编辑，但下游特征仍消费 legacy output（C05）。
4. **revision/undo 语义**：`sketchRevision`/`assemblyRevision` 被 BriefcaseTxns undo 回退，
   与 ADR-MAP-09 的“undo 追加、不回退序号”及 stale-base 语义冲突（C06/H07）。
5. **Query/GS/manifest 存储契约**：compiled refs、artifact store、manifest contractHash、
   Q-7 sourceToken 的推荐与已批准 ADR 存在缺口；一旦写入 schema/握手，回滚成本高
   （C07/H03/H04/H05）。

---

## 1. Findings

### 1.1 Critical

| ID | 严重度 | DRAFT + 章节 | Finding | 证据 | 为什么重要 | 建议解决 | 阻塞 Owner？ |
|---|---|---|---|---|---|---|---|
| C01 | Critical | `AIRR-ASSEMBLY-MATE-01` §0 D-A/D-B、§2.1、§9.2、§10 OD-15 | 首切片包含 Assembly tab + occurrence + **Fastened Mate UI** + BIS 持久化，但已批准 ADR 把 Assembly/Mate/3D solver 放在 **AG6**；ADR-G0-08 §2.3 明确“无 solver ADR/真栈证据前不做 Mate UI”。DRAFT 只把 ADR-G0-08 列为 OD-15，未处理 ADR-MAP-03 §2.6/ADR-MAP-12 §2.1 的 AG6 阶段门，D-A/D-B 仍建议批准。 | ADR-MAP-03 §2.6（“mates/MateDefinition/3D mat solver/Assembly UI 后置 AG6”）；ADR-MAP-12 §2.1（“Assembly typed tab、MateDefinition、3D solver：AG6 实现”）；`MODELING-ARCHITECTURE-PROGRAM-2026-12.md` MAP-D17；`MAP-FULL-WBS-2026-12-06.md` G-01/G-02（AG6；G-02 依赖绳墨 3D）；ADR-G0-08 §2.3/§5.3。 | 这不是“后续计划”而是一次对已批准阶段顺序的实质修改；若批准，会在 AG1–AG5 的身份/history/GS/undo 基础未就绪时冻结装配 schema 和 UI。 | Owner 明确二选一：(A) 维持 AG6，本 AIRR 只作 pre-AG6 原型且不写产品 BIS/UI；(B) 正式重排 AG6 并修订 ADR-MAP-03/12 与 WBS。D-A/D-B 必须等 C01 与 OD-15 同时裁决后才可签。 | 是 |
| C02 | Critical | `AIRR-ASSEMBLY-MATE-01` §5.1、D-F、OD-02 | `assemblyId` 的分配写成“NamingService，若采用；否则由 Document/Tab service 分配并写入 `LubanAssemblyDefinition`”。这给同一身份留下第二个分配者。 | ADR-MAP-03 §2.3“命名服务统一分配：ID 由文档级命名服务分配并持久”；§2.1“不透明、文档作用域、永不复用”。DRAFT 的 D-F 本身也写“由 NamingService 分配”，与 §5.1 的 fallback 自相矛盾。 | 身份分配者一旦分叉，copy/fork/undo/restore 与跨文档解析会出现两套 ID 生命周期；后续无法靠改名修复。 | 删除 Document/Tab service fallback；`assembly`/`mate`/`occurrence` idKind 必须进 NamingService（additive schema），未就绪则零写、不创 assembly。 | 是 |
| C03 | Critical | `AIRR-ASSEMBLY-MATE-01` §5.2 `AssemblyCommand`、§5.4、A-08 | authored command 只有 `opId`/`baseRevision: string`，缺少 ADR-MAP-09 的完整 `CommandEnvelope`：`baseRevision` 应为 SourceToken、应包含 `idempotencyKey`/`payloadHash`、`groupId` 服务端绑定；A-08 仅靠 `BriefcaseTxns` 宣称“一组一次 undo”，但没有 application journal 组协调。 | ADR-MAP-09 §2.2（`CommandEnvelope{opId, baseRevision: SourceToken, idempotencyKey, actor, sessionId, groupId, config, payload, payloadHash}`）、§2.4（一组可多物理事务、一次 undo）、§2.8 CMD-1/UND-1；ADR-MAP-02 §2.4（journalSeq 单调、undo/redo 不回退）；shared `command.ts:160-170`。 | 没有完整 envelope，stale-base、重试幂等和“一次 accept 一次 undo”不可证明；若 solve receipt 走独立 internal txn，A-08 可能只撤销 authored txn，留下半组。 | 采用完整 CommandEnvelope；定义 authored + receipt 的同一 journal group/补偿；A-08 增加多物理 txn、崩溃补偿和 undo 负例；按 ADR-MAP-09 CMD-1/UND-1 验收。 | 是 |
| C04 | Critical | `AIRR-ASSEMBLY-MATE-01` §5.2 DTO、§5.3 BIS 映射 | 新 DTO 声称复用 shared，但实际形态与已有 shared/已批准 ADR 不一致：`assemblyId` vs shared `assemblyScope`；`occurrencePath`/`seedPlacement` vs `AssemblyOccurrenceDefinition.path`/`localPlacement` 与 `AssemblyOccurrenceRecord.occurrencePath`/`initialPlacement`；`AssemblyFastenedMateDto` 缺 `auxiliary`/`dofSet`/`relationEligible`，不能通过 shared `MateDefinition` 校验。 | shared `mate.ts:2236-2249`（`MateDefinition.assemblyScope`、`endpoints.auxiliary`、`dofSet`、`relationEligible`）；shared `assembly.ts:358-380`（`path`、`localPlacement`）；`assembly.ts:1677-1700`（`occurrencePath`、`initialPlacement`）；ADR-MAP-12 §2.4。 | 如果按 DRAFT 冻结，会产生第三套 occurrence/mate 形状；若用 shared parser 则直接失败，若不用则形成第二契约。存储后再统一需要迁移。 | 逐字段改用 shared 名称（`assemblyScope`、`path`、`localPlacement`/`initialPlacement`）；若必须有 assembly 专用 DTO，定义版本化转换并证明与 shared 全等；补齐 MateDefinition 必填字段。 | 是 |
| C05 | Critical | `SKETCH-V2-PERSISTENCE` §2.6 P2 表、§4.2/§4.5 | P2 表写“特征仍用旧路径/legacy output”：v2 设计已编辑，但下游特征继续消费旧 `Sketch.params`/legacy output。 | ADR-MAP-05 §2.4“下游绑定 `sketchRevision`，不读可变 `Sketch.params`；solved 坐标是派生 artifact”；ADR-MAP-15 §8.3 under-constrained 默认 `outputEligible=false`，下游必须 `valid && outputEligible`；P0-06 单一事实源。 | 这是第二个事实源：用户看到/编辑 v2 设计，特征却用旧解算结果，静默产出错误几何；且与 under-constrained 不可消费直接冲突。 | P2 必须二选一：(A) 生成 v2 `SketchOutput` 后才允许下游消费；(B) 未生成输出时 fail-closed 阻断下游。禁止 legacy output fallback；增加负例测试。 | 是 |
| C06 | Critical | `SKETCH-V2-PERSISTENCE` §2.5（`sketchRevision` 单调 +1）、§3.7、§5.3 | `sketchRevision` 被定义为“非负、单调递增；每次成功设计写 +1”，但同时完全依赖 `BriefcaseTxns` undo。undo 会恢复旧 row/aspect，可能把 revision 从 N 回到 N-1；旧客户端持有的 baseRevision 可能在 undo 后重新变为“有效”。 | ADR-MAP-09 §2.3“undo/redo/rebase 都以新事件追加，不得回退、覆盖或重用 journalSeq”；§2.8 REV-1；ADR-MAP-02 §2.4 同一原则。 | 乐观锁/缓存以 revision 为键时，undo 会让旧 base 重新可写，导致覆盖恢复后的状态；与“单调递增”承诺矛盾。 | 分离“内容 revision”与“单调 journal/op sequence”；明确 undo 是写新 revision（新 op）还是回退内容；base/stale/cache 使用不可回退的 token；增加 undo/redo 后 stale 测试。 | 是 |
| C07 | Critical | `DECISION-PACKAGE` §2.2 N4-A/N4-B、§2.3、§2.6 | N4-A 推荐“QuerySpec 唯一设计事实；compiled refs 只进可丢弃 Cache”，并把 `compiled` 描述为“可为 wire 兼容保留字段但写入时剥离/忽略”。这与已批准 ADR-MAP-06 的 `SelectionInput.compiled?: CompiledQuery`（可持久化可选 compiled refs）不一致。 | ADR-MAP-06 §2.1“每个几何选择输入持久化 QuerySpec + 可选 compiled `PersistentRef[]`”；§2.3 `SelectionInput{scope,spec,query,compiled?}`；`AG1-BIS-SCHEMA-BACKEND-DESIGN` 的 `FeatureInstance.queries` 也保留 `compiled?`。P0-07 禁止静默 strip。 | “Cache-only”本身合理，但必须先修订 ADR-MAP-06；否则实现会面对“可选持久 compiled”与“必须剥离”的双重指令，或者出现两种 reader 行为。 | Owner 明确：保留 ADR-MAP-06 可选 compiled（带 token/hash 校验），或正式修订为 cache-only；无论哪种，禁止 `zod strip` 静默丢弃，读写两态必须可解释。 | 是 |
| C08 | Critical | `SKETCH-V2-PERSISTENCE` §2.5、§5.2 | DRAFT 说 designHash “按 M3/shared 约定采用 `sha256:<64 lowercase hex>` 形状（最终格式以契约评审为准）”。`designHash = sha256(canonicalJson(SketchDefinitionV2))` 已经是 ADR-MAP-15 §3.4 的已批准决定；同时当前 `validateSketchV2Fields` 只检查“非空字符串”，并不校验 sha256/64hex。 | ADR-MAP-15 §3.4；`luban-cad/packages/shared/src/rpc/v2-fields.ts:364-369`（仅 non-empty）；`LubanFeatureRpcInterface.ts:1553`（注释写 sha256(canonicalJson)）；`sketch-ir.ts` 的 `SketchSolveResult` 也只要求非空 designHash。 | 如果按“最终以评审为准”重新打开格式，会丢失已批准决定；如果保留 sha256 但不收紧 validator，非法/非 canonical hash 可进入 row/aspect，破坏缓存键与篡改检测。 | 保持 ADR-MAP-15 的 sha256(canonicalJson) 不变；更新 `v2-fields.ts`/`SketchSolveResult` 校验并在 X-31/manifest/bundle 中登记；增加 format 负例。 | 是 |

### 1.2 High

| ID | 严重度 | DRAFT + 章节 | Finding | 证据 | 为什么重要 | 建议解决 | 阻塞 Owner？ |
|---|---|---|---|---|---|---|---|
| H01 | High | `SKETCH-V2-PERSISTENCE` §3.5 步骤 8–10、§3.7 | `applySketchEdit` 在同一个 BriefcaseTxns/写事务内完成“NamingService 分配 → 物化 design → 严格解析 → 专用 worker 求解 → 写 aspect”。求解 worker 调用被放在打开的事务/写租约内部。 | ADR-MAP-02 §2.2（GS 求值与 MS 写回分离；写回事务内重查 token/lease/digest）；ADR-MAP-15 §5.3（commit 一次 FeatureOp/BriefcaseTxn，但没有要求外部 worker 在 txn 内）。 | 长时间 worker 调用会拉长事务/租约；worker 崩溃/超时会使事务边界和零写证明复杂化；与“求解失败零设计写”冲突。 | 在开启写事务前用 draftKey 求解/校验，事务内只做最终 reparse/身份/一致性写；或显式定义事务时限、worker fault/lease 续期/回滚，并给出真栈负例。 | 是 |
| H02 | High | `SKETCH-V2-PERSISTENCE` §2.2/§2.3/§3.10 | 迁移语义自相矛盾：§2.2 允许 `nominalSource:"legacySolvedSnapshot"`，§2.3 又写“v2 设计不得复制旧 solved 数值到 `SketchDefinitionV2`；迁移记录只用 sourceParamsHash”。同时 `sourceParamsHash` 是 64-bit FNV-1a，非密码学 hash。 | ADR-MAP-15 §4.5（“当且仅当证据成立时，v2 可以包含从旧快照解码的名义值，标记 `nominalSource`，仍进入 designHash”）；§4.2 要求 preMigrationHash/证据；`AG1-B0-SKETCH-SCHEMA-MIGRATION` P2（`sourceParamsHash` = `legacy-params-v1:` + 64-bit FNV-1a，非防篡改）。 | 迁移是否复制名义值、用什么 hash 证明，是后不可逆的数据决定；FNV 碰撞可能让错误快照通过“证据”检查。 | Owner 明确选择：允许 ADR-MAP-15 §4.5 的名义值迁移（推荐，带 `nominalSource`），或禁止复制；迁移 hash 建议用 SHA-256（或登记 FNV 仅作非安全对照并另加 SHA-256 pin）。增加篡改/碰撞负例。 | 是 |
| H03 | High | `DECISION-PACKAGE` §3.1/§3.3/§3.10 | GS artifact store 只写了 CAS/locator、dirty port、pin/审批清理；未定义 tenant/workspace 隔离、artifact ACL/PEP、加密、保留/GC、审计。 | ADR-MAP-02 §2.3（CAS、可达 revision pin、默认拒绝跨租户去重、owner 审批 orphan 清理）；P0-07 公私/租户边界。 | 几何 artifact 是客户数据；若 locator 可跨租户解析或缺 ACL，会成为数据泄露/误删面；后续改协议成本高。 | GS-D2 增加：tenant/workspace scoped locator、每入口 PEP、加密/密钥、保留/GC、跨租户 dedup=deny、审计与负例；在 Security 评审前不批准 GS-P1。 | 是 |
| H04 | High | `DECISION-PACKAGE` §4.3、§4.2 | 运行时握手只建议 `{interfaceVersion, manifestHash, sharedPackageVersion}`；registry 的 per-row `contractHash` 被降为“CI/对账/接口 conformance”，明说“运行时不强制用它做写门”。 | ADR-MAP-07 §2.1“`contractHash` 对规范化语义契约、版本、迁移目标和依赖版本计算，用于握手及 generated-diff 检查”。FEATURE-MANIFEST-V0 的握手也确实只用 interfaceVersion+manifestHash+sharedPackageVersion，但 decision package 未解释如何满足 ADR-MAP-07。 | 若 manifestHash 不覆盖 `contractHash`，122 接口中未进入 21 FeatureManifest 的契约在运行时没有 conformance 门；与已批准 ADR 不一致。 | 明确把 per-row `contractHash` 纳入 manifest entries/manifestHash，或正式修订 ADR-MAP-07 并在 decision package 记录；给出 122/21 两层的握手矩阵。 | 是 |
| H05 | High | `DECISION-PACKAGE` Q-7 §1.3/§0.4 | Q-7 请求要求完整 `sourceToken{changesetId,journalSeq,sessionId,branchId}` 与 `historyPosition`；但最小持久 journal sequence 仍在 ADR-MAP-02 §2.4/ADR-MAP-09 §2.3 的 AG2/AG3 前置，当前 FeatureOp envelope 未实现。decision package 没把 journal/token 作为 Q-7 前置门。 | ADR-MAP-02 §2.4（最小单调 journal seq 必须在 WP-18/WP-11/AG3 前交付，否则 token 验收推迟 AG4）；ADR-MAP-09 §2.3；`AG1-RPC-V2-WRITE-STATUS` 明确 operation groups/FeatureOp envelope 未做。 | Q-7 无法在真实栈生成合法 sourceToken/historyPosition，可能被迫用合成/内存序号，违反 ADR-MAP-02。 | 将 Q-7 实现门改为“最小持久 journal + source token + historyPosition 语义已就绪”，或定义只读 token adapter 并明确不用于写；增加 Q7-T token 缺失/回退负例。 | 是 |
| H06 | High | `AIRR-ASSEMBLY-MATE-01` §5.2 `AssemblySolveReceiptDto`、§5.3、§6 | 回执 DTO 使用 `placementHash`，而 shared `MateSolveResult` 的确定性结果是 `solvedHash`；DTO 也没有 `sourceToken`/`command`/`config`/`envelope`，但 BIS 表又列了 `sourceTokenJson`。 | shared `mate.ts:3263-3279`（`MateSolveResult.solvedHash`、`sourceToken`、`command`、`config`、`envelope`）；ADR-MAP-12 §2.5；DRAFT §5.3 `LubanAssemblySolveReceipt` 表含 `sourceTokenJson`。 | 回执无法证明“该 placement 对应哪次 source/command/config/solver 结果”，stale/validity 判定缺少绑定；与 shared 结果 hash 不一致。 | 使用 `solvedHash`；回执至少绑定 sourceToken/command/config/queryResolutionDigest/envelope；DTO 与 BIS 表统一；增加 stale/tamper 负例。 | 是 |
| H07 | High | `AIRR-ASSEMBLY-MATE-01` §5.2/§5.3 | revision 模型不唯一：`AssemblyOccurrenceDto.revision: number`、`AssemblyCommand.baseRevision: string`、receipt `assemblyRevision: string`、definition `assemblyRevision` 未定类型；undo 后这些值如何变化未定义。 | shared `MateSolveRequest.assemblyRevision: string`；`AssemblyOccurrenceDto` 新增 number；ADR-MAP-09 §2.3/§2.8。 | 与 C06 同类：内容 revision 被 undo 回退后，stale/幂等/回执可能误判；类型不一致会冻结出混乱契约。 | 定义单一 assembly revision 模型（内容 revision + 不可回退 token）；明确 occurrence revision 语义；统一字符串/数值类型；加 undo/redo 测试。 | 是 |
| H08 | High | `SKETCH-V2-PERSISTENCE` §3.2 选项 D、§3.3、§3.7 | `replaceSketchDesign` 作为 migration/import/admin 全量替换，明确“不进用户 undo”。P0-10 要求不可逆操作必须登记例外 + 预览→确认→提交 + 审计；DRAFT 没有登记 P0 例外，也没有定义权限/HITL。 | P0-10；ADR-MAP-15 §10.2（不可逆/迁移需 HITL 或可逆 op）；`EXCEPTIONS.md` 的 X-05 是既有草图例外，不是全量替换的空白授权。 | 该 API 可成为绕过 normal undo 的后门；Agent/管理员可静默覆盖设计。 | 限定为维护 CLI/受控导入路径，要求显式 HITL、ACL、审计和 P0 例外登记；禁止普通 UI/Agent 调用；或删除该 API，只保留迁移 CLI。 | 是 |
| H09 | High | `DECISION-PACKAGE` §2.5 N4-S1 | N4-S1 推荐“additive `LubanCAD 1.0.4`”，但 1.0.4 已经包含 M3 的 `SketchDesign`/receipt/output 类；再向同一 1.0.4 加入 `QueryCompiledCache`/`EvalReceipt` 会使“1.0.4”出现不同类集。 | `AG1-BIS-SCHEMA-BACKEND-DESIGN` §2（版本占位 1.0.4，最终由 schema ADR 定）；`AG1-B0-SKETCH-SCHEMA-MIGRATION` 1.0.4 additive M3 类；X-30 对 pre-M3 1.0.4 仅 recreate。 | reader/writer/schema 版本门无法区分“M3 1.0.4”与“N4 1.0.4”；旧文档可能被误判为缺类或需要重写。 | Owner 决定并使用新版本（1.0.5）或明确 1.0.4 为累积类集且定义 pre-N4 1.0.4 失败码/重建策略；旧 fixture 覆盖。 | 是 |
| H10 | High | `AIRR-ASSEMBLY-MATE-01` D-B/OD-07/§6 | 首切片使用 `solverId="reference-fastened"` 纯 TS aligner，同时申请 Fastened mate UI 与 BIS persistence。ADR-G0-08 §2.3 要求在 solver ADR/真栈证据前不做 Mate UI；ADR-MAP-12 §2.5 要求独立 3D mate-solver 子系统（版本化 C ABI/进程隔离）用于产品。 | ADR-G0-08 §2.3；ADR-MAP-12 §2.1/§2.5；DRAFT OD-15 自己承认 ADR-G0-08 冲突，但 D-B/D-A 仍建议批准 UI。 | 若 UI 落地，用户会认为 Fastened 已被产品求解器支持；reference aligner 不是独立 worker，也没有 ADR/真栈证据，违背“不假装配约束”。 | 首切片改为 occurrence-only；reference aligner 仅进测试/harness，不进产品 UI；或 Owner 先修订 ADR-G0-08/ADR-MAP-12 并接受 reference-only 能力标签。 | 是 |
| H11 | High | `DECISION-PACKAGE` §3.3 | GS 协议片段与 shared/ADR-MAP-02 不精确一致：`EvalRequest.command` 被写成 `{opId, baseRevision, groupId, actor}`，但 shared `parseEvalRequest` 要求 `command.baseRevision === sourceToken` 且 `CommandEnvelope` 含 `idempotencyKey`/`payloadHash`；片段也省略 `resolvedRefs`，并缺少 ADR-MAP-02 的 `materializedParams`。 | shared `gs-protocol.ts:1827-1840`（EvalRequest 字段）、`1962-1967`（baseRevision 必须等于 sourceToken）、`command.ts:160-170`；ADR-MAP-02 §2.2（materializedParams/resolvedRefs）。 | 如果按片段冻结协议，现有 shared parser 会拒绝；或者会绕过 idempotency/stale-base 字段；ADR 与 shared 的 `materializedParams` 差异也未解决。 | 直接引用 shared `EvalRequest`/`CommandEnvelope` 类型；明确 `materializedParams` 是 opPlan 内还是独立字段；增加 parser 正/负例；不得形成第三套协议形状。 | 是 |

### 1.3 Medium

| ID | 严重度 | DRAFT + 章节 | Finding | 证据 | 为什么重要 | 建议解决 | 阻塞 Owner？ |
|---|---|---|---|---|---|---|---|
| M01 | Medium | `DECISION-PACKAGE` §3.2 GS-T1 | 推荐同机 GS 进程池，但没有把 ADR-MAP-02 的“先 in-MS 模块（同接口）再进程池”列为阶段门。 | ADR-MAP-02 §2.1“迁移顺序：先 in-MS 模块（同接口、纯重构、强制第一步），再进程池（仅 transport 变化）”。 | 跳过 in-MS 会同时引入协议/进程/崩溃隔离三类变量，难以证明语义一致。 | GS 关闭条件增加 in-MS conformance 阶段；进程池作为 transport 迁移；保留同语义回退。 | 条件 |
| M02 | Medium | `AIRR-ASSEMBLY-MATE-01` §5.2/§7 | `setSeedPlacement` 作为 assembly authored command，与“occurrence placement 拖动优先复用 `TransformElementsTool`/标准事务”并存；没有定义二者边界。 | P0-05 直接编辑走 `EditTools.startCommand` + 标准 IPC；DRAFT §7 自己说优先复用标准变换工具。 | 同一个 placement 变化有两种写入口，可能形成第二套 undo/审计。 | 明确普通拖动只走标准变换工具；`setSeedPlacement` 仅用于非交互/导入/显式命令，或删除并复用标准工具。 | 条件 |
| M03 | Medium | `AIRR-ASSEMBLY-MATE-01` §5.3 `GeometryPart`、§9.2 | occurrence 几何引用 `GeometryPart`，但 X-07 仍 OPEN；binary `geometryStream`/BRep 写入在当前 pre-handshake addon 上可能 fail-closed。 | `EXCEPTIONS.md` X-07（N7-FIX3 + write/restore 残余）；DRAFT §5.3 仅说“须走既有 native BRep 握手（X-07）”。 | 若 Assembly 首切片写 GeometryPart，可能在 X-07 未闭合环境无法插入/冷开；不能把它当纯 BIS 功能。 | 明确 X-07 兼容矩阵：loaded 2/38 addon vs pre-handshake；Assembly 首个切片使用非 BRep/只读或登记 X-07 门；增加真栈负例。 | 条件 |
| M04 | Medium | `DECISION-PACKAGE` §2.6 N4-M1 | 迁移/回滚列了 dry-run/apply/verify/rollback，但没有像 ADR-G0-15 那样明确 backup/checkpoint、失败补偿和恢复演练。 | ADR-G0-15（Proposed）迁移契约；ADR-MAP-02 artifact/GC。 | QuerySpec 迁移会改写设计事实；没有备份/恢复证据不能证明可回滚。 | 在 N-4 关闭条件加入 backup/checkpoint、恢复演练、旧 fixture 与失败零写证据。 | 条件 |
| M05 | Medium | `SKETCH-V2-PERSISTENCE` §2.1 | `SketchDesign` 同时有 `definitionJson`（含 plane/unitSystem）与独立 `planeJson`/`unitSystemJson`；DRAFT 只规定 sketchId/paramsVersion/revision/designHash 的一致性，没有规定 plane/unit 两处的一致性/权威。 | `AG1-BIS-SCHEMA-BACKEND-DESIGN` 的 `SketchDesign` 字段；ADR-MAP-15 §3.4 的 designHash 覆盖 plane/unitSystem。 | 两处 plane/unit 漂移会导致 designHash 与实际读取的 plane 不一致；后续迁移/缓存会出错。 | 明确 `definitionJson` 是唯一权威，`planeJson`/`unitSystemJson` 是投影或删除；读取时重算一致性；加漂移负例。 | 条件 |
| M06 | Medium | `SKETCH-V2-PERSISTENCE` §2.5/§2.1 | DRAFT 写“`sketchId`：row/aspect/`SketchDefinitionV2` 三处一致”，但 public B0 的 `SketchDesign` 字段列表没有独立 `sketchId`（只在 `definitionJson` 内）。 | `AG1-B0-SKETCH-SCHEMA-MIGRATION` 1.0.4 `SketchDesign` 字段；`AG1-BIS-SCHEMA-BACKEND-DESIGN` 表。 | 若实现按“aspect 也有 sketchId”加字段，会偏离已设计 schema；若不解释，则是错误的一致性断言。 | 改为“row marker 与 definitionJson.sketchId 一致；aspect 通过 definitionJson 承载”；或正式增加 aspect 字段并版本化。 | 条件 |
| M07 | Medium | `DECISION-PACKAGE` §2.3、`SKETCH-V2-PERSISTENCE` §3.4 | N-4 推荐 `SketchDesign.definitionJson` 保存 `SketchExternalReference.source`，但 Sketch DRAFT 明确 P1/P2 不新增/改写 externalRefs，B-15-11/AG3 未批准。 | ADR-MAP-06 §2.7；ADR-MAP-15 §12 B-15-11；SKETCH DRAFT §3.4 第 6 条。 | N-4 若先冻结 external source 字段，会早于 query/op-local 实现，形成不可填的 schema 或误导“已支持”。 | N-4 schema 评审把 externalRefs 字段标为 gated/reserved，或等 B-15-11 后再冻结；增加空值/未解析负例。 | 条件 |
| M08 | Medium | `DECISION-PACKAGE` §4.2 MF-A | MF-A 的 registry + “受评审的 overlay” 是分层单一来源，但 overlay 本身是手写可执行字段来源；没有定义 owner、版本、freeze 和 CI 全等门。 | ADR-MAP-07 §2.1 registry 单一 authoring；FEATURE-MANIFEST-V0 generated/manual equality。 | overlay 不受 registry 版本约束时，会重新产生双写；CI 只能发现不能消除。 | 把 overlay 作为版本化 authored input 纳入 CCB/freeze；定义 overlay→manifest 生成和 diff=0 门；禁止运行时手改。 | 条件 |
| M09 | Medium | `DECISION-PACKAGE` §4.3 | registry 被当作 authoring source，但当前 `docs/parity/part-studio-interface-registry.json` 没有 `registryVersion`（只读核对：126 interfaces、schemaVersion 1、`reconciliation=unreconciled`、全部 `paramsVersion=0`）。manifest hash 输入未明确包含 registry 版本。 | registry JSON 只读解析；ADR-MAP-07 registry `registryVersion` 字段设计。 | 没有 registry 版本，manifest/hash 的来源不可版本化定位；CI 只能比字节，不能说明哪一版接口目录被冻结。 | 增加 `registryVersion`（或 contractAnchor）并纳入 manifest hash/contract-freeze；定义 126/122 对账版本。 | 条件 |
| M10 | Medium | `DECISION-PACKAGE` §1.6 Q-7 | Q-7 `previewOnly:true` 允许 `preview:` nodeId，但 shared `parseQuerySpecV2` 明确拒绝 `preview:`，且该 parser 是持久化边界。DRAFT 未定义 preview parser 与 persisted parser 的分离/证明。 | shared `query-v2.ts:477-489`（`preview:` ids intentionally not accepted；persisted boundary）；Q-7 §1.6。 | 若为 preview 放宽同一 parser，可能让 `preview:` 被持久化；若另写 parser，需证明不会进入写路径。 | 定义独立 preview-only parser 和持久化前二次 `parseQuerySpecV2`；增加 preview→persist 拒收负例；X-31/freeze 更新。 | 条件 |
| M11 | Medium | `SKETCH-V2-PERSISTENCE` §3.7 | DRAFT 只覆盖 undo/幂等，没有定义 push/pull/rebase 对 v2 设计的 cache/seed/receipt 失效；ADR-MAP-09 明确 push 清 native undo、pull/rebase 需 cache 失效。 | ADR-MAP-09 §2.6；ADR-MAP-02 §2.4 epoch/branch fencing。 | v2 solve/output cache 在 push/rebase 后可能继续被消费；`sketchRevision` 跨 epoch 不能裸比较。 | 增加 push/pull/rebase 语义、token/epoch 校验、cache 丢弃；测试跨 push 无假 undo、无 stale output。 | 条件 |
| M12 | Medium | `DECISION-PACKAGE` Q-7-A | Q7-A 推荐在 `LubanFeatureRpcInterface` 增加 `resolveQuerySpec`；ADR-MAP-16（DRAFT/Proposed，未签）§2.4 明确“不新增任何 RPC 方法”。DRAFT 说需要新 ADR，但没有明确写出“Q7-A 必须显式修订/替代 ADR-MAP-16 的该非目标”，也没有单独 Owner 选择。 | ADR-MAP-16 §1.4/§2.4；AG1-B0-QUERY Q-7（未批准）；DRAFT Q-7 §1.10。 | 不显式处理会让 Q7-A 看起来像 ADR-MAP-16 的自然延伸，而不是新决定；也可能让 ADR-MAP-16 的 R1 范围被误改。 | Owner 单独选择 Q7-A/B/C；Q7-A 附“修订 ADR-MAP-16 非目标 + 新 ADR + 版本 bump”条件；不把 Q-7 与 N-4/GS/Manifest 打包成一次默认批准。 | 条件 |

### 1.4 Low

| ID | 严重度 | DRAFT + 章节 | Finding | 证据 | 为什么重要 | 建议解决 | 阻塞 Owner？ |
|---|---|---|---|---|---|---|---|
| L01 | Low | `SKETCH-V2-PERSISTENCE` §1.3/§3.10 | DRAFT 引用的 `validateAlreadyV2` 及 `SketchV2Migration` 私有服务名在当前公开证据中没有同名函数/类；`SketchDesignService` 有公开记录，`SketchV2Migration`/`validateAlreadyV2` 不能从公开仓核验。 | `AG1-B0-SKETCH-SCHEMA-MIGRATION` 仅记录 M3 迁移的类别级事实；公开仓无 `validateAlreadyV2`；private backend 不可核验。 | 具体函数名可能误导设计者以为已有 greenfield 验证分支；实际可能只是迁移验证的私有实现。 | 改为“M3 verify 的迁移假设”类别级描述；在私有证据指针中登记函数名；不把未核验名称当公开事实。 | 否 |
| L02 | Low | `AIRR-ASSEMBLY-MATE-01` §5.1/§5.2 | `MateConnectorRef` 描述只列 `outputRef + bodyId + owner/attachTo + MateRefScope`，漏了 shared 的 `connectorId`/`refVersion`/`scope`；endpoint 和 connector 内都带 `expectedOutputRevision`，存在重复 pin。 | shared `mate.ts:1047-1058`（`connectorId`/`refVersion`/`scope`/`expectedOutputRevision`）；`MateEndpoint` 也有 `expectedOutputRevision`。 | 字段遗漏会让实现另造连接器身份；重复 pin 可能导致两个 revision 冲突。 | 逐字段引用 shared `MateConnectorRef`；明确 `expectedOutputRevision` 只保留一个权威位置（endpoint 或 connector），另一个为投影。 | 否 |
| L03 | Low | `DECISION-PACKAGE` §1.3 Q-7 response | Q-7 response 增加 `status:"blocked"` 作为第五个状态，而 ADR-MAP-06 的四态是 resolved/stale/ambiguous/unsupported。DRAFT 说它是“请求级失败”，但仍放在同一 status 字段。 | ADR-MAP-06 §2.5 四态；DRAFT §1.3 注释。 | 消费者可能把 `blocked` 当解析结果而非传输/请求错误，破坏四态分支。 | 将请求级错误放入独立 error envelope/code（如 `query/blocked`），`status` 保持四态；或显式版本化五态并更新 ADR-MAP-06。 | 否 |
| L04 | Low | `DECISION-PACKAGE` §4.3 | 把 manifest hash 放到 `contract-freeze.json` 顶层 `manifest` 段，但当前 `contract-freeze.json` 只有 `schemaVersion/description/hashAlgorithm/hashNormalization/contracts`，没有 manifest 段；未说明是否 bump 清单 schemaVersion。 | 只读解析 `docs/architecture/contract-freeze.json`：顶层无 `manifest`；contracts 为 2 个 RPC。FEATURE-MANIFEST-V0 D-M0-8 建议顶层 manifest 段。 | 新顶层字段可能让现有 freeze 工具/消费者失败；不说明 schema 版本会造成兼容性歧义。 | 在 manifest storage ADR 中定义 `contract-freeze.schemaVersion` bump、兼容 reader、manifest 段 schema；不要手写或另建第二冻结位置。 | 否 |

---

## 2. Owner 问题（最小可行动集合）

> 以下是“在这些问题回答前，DRAFT 不应被视为可执行决策”的最小集合。选项为建议，不是批准。

### 2.1 SKETCH-V2

1. **P1/P2 下游消费模型**：(A) 未生成 v2 `SketchOutput` 前阻断下游（推荐）；(B) P2 就生成 v2 output；(C) 继续用 legacy output（拒绝，违反 C05）。Owner 必须先选 A 或 B。
2. **revision/undo**：(A) 内容 revision + 独立的单调 journal/op sequence（推荐）；(B) 只保留内容 revision，undo 回退；(C) 每次 undo 写新 revision 的显式 op。若选 B，必须撤销“单调”承诺并证明 stale-base 不会因 undo 复活。
3. **求解事务边界**：(A) 事务外用 draftKey 求解，事务内只 reparse/写（推荐）；(B) 事务内 worker 求解，需给出 lease/超时/崩溃/零写证明。Owner/架构必须选一个。
4. **迁移名义值**：(A) 保留 ADR-MAP-15 §4.5 的 `nominalSource` 名义值，迁移 hash 用 SHA-256（推荐）；(B) 禁止复制，仅 sourceParamsHash；若保留 FNV，登记为非安全对照并增加独立 SHA-256 pin。
5. **`replaceSketchDesign`**：(A) 仅维护 CLI/受控导入，HITL+ACL+审计+P0 例外（推荐）；(B) 普通产品 API（拒绝）；(C) 删除该 API。Owner 需明确。
6. **designHash**：(A) 保持 ADR-MAP-15 §3.4 的 sha256(canonicalJson) 并收紧 validator（推荐）；(B) 重新打开格式（需新 ADR）。不要仅写“最终以评审为准”。
7. **greenfield 与 externalRefs**：(A) 先实现 greenfield 验证分支，B-15-11 前 externalRefs 只读/空（推荐）；(B) 允许未实现字段；Owner/架构选择。
8. **首切片实体范围**：(A) point/line/circle/arc/spline + 已批准约束/尺寸（推荐）；(B) 13 实体全量。未移植工具必须禁用。

### 2.2 DECISION-PACKAGE（Q-7/N-4/GS/Manifest）

1. **Q-7 RPC 面**：A（Feature RPC additive read）、B（内部 resolver）、C（独立 Query RPC）、D（扩展旧 resolveFaceRef，拒绝）。推荐 A，但**仅**在显式修订 ADR-MAP-16 §2.4 的“不新增方法”非目标并新立 Q-7 ADR 后；否则选 B。
2. **Q-7 前置**：是否把最小持久 journal/sourceToken/historyPosition 作为 Q-7 实现门。推荐“是”；否则 Q-7 只能用合成 token，违反 ADR-MAP-02。
3. **N-4 compiled refs**：cache-only（推荐，但需修订 ADR-MAP-06）vs 保留 `SelectionInput.compiled` 可选持久。无论哪种，禁止静默 strip。
4. **N-4 schema 版本**：1.0.4 累积类集 vs 1.0.5/独立 Query schema。推荐 1.0.5 或明确独立版本，避免与 M3 1.0.4 冲突。
5. **GS 拓扑**：同机池前是否强制 in-MS 同接口阶段。推荐强制；否则不批准 GS-D1。
6. **GS 协议**：是否采用 shared 精确 `EvalRequest`/`CommandEnvelope`（推荐）；`materializedParams` 归属必须明确。
7. **GS artifact store**：tenant/ACL/加密/保留/GC 是否作为 GS-D2 的批准条件。推荐是；在 Security 评审前不接线。
8. **Manifest source**：MF-A（registry authoring + generated 21）推荐，但需 ADR-G2-01 修订；MF-B 拒绝。
9. **Manifest hash/握手**：是否把 per-row `contractHash`/`registryVersion` 纳入 manifestHash 或正式修订 ADR-MAP-07。推荐纳入；否则明确 122 接口运行时不 conformance 的边界。
10. **NR/sketch manifest**：是否保留独立 sketch manifest section（推荐）或接受 FEATURE-MANIFEST-V0 S6 的未批准缩减。Owner 不能默认 S6。

### 2.3 AIRR-ASSEMBLY-MATE-01

1. **阶段/范围**：(A) 维持 AG6，本 AIRR 仅原型/不写产品 BIS/UI；(B) 批准 occurrence-only pre-AG6 原型；(C) 批准含 Fastened Mate UI 的完整首切片。推荐 A 或 B；不推荐 C。Owner 必须明确重排/例外，不能只签 D-A。
2. **身份**：NamingService 唯一分配 `assemblyId`/`OccurrenceId`/`MateId` vs Document/Tab fallback。推荐前者；fallback 删除。
3. **RPC/P0-05**：新建 assembly 域 RPC（需 ADR 明确 P0-05 边界）vs 扩展 FeatureOp vs 仅标准变换工具。推荐 occurrence-only 先用标准工具；域 RPC 在 ADR 后。
4. **DTO 复用**：使用 shared `assemblyScope`/`path`/`localPlacement`/`initialPlacement` 和完整 `MateDefinition` 必填字段 vs 新 assembly DTO。推荐前者；不允许第三形态。
5. **Command/undo**：完整 `CommandEnvelope` + journal group vs 只用 BriefcaseTxns。推荐前者；A-08 需多 txn/补偿测试。
6. **Mate/solver**：Fastened 仅进测试/harness vs 进产品 UI。推荐 test-only；产品 UI 等 ADR-G0-08/ADR-MAP-12 的 solver ADR + 真栈证据。
7. **Receipt**：使用 shared `solvedHash` + sourceToken/command/config/envelope vs `placementHash` 摘要。推荐前者。
8. **Schema/X-07**：独立 `LubanAssembly` 域 schema + 版本 vs additive `LubanCAD`；X-07 兼容矩阵是否作为首切片门。推荐独立 schema + X-07 门；未闭合时限制 BRep/GeometryPart 路径。

---

## 3. 交叉一致性与合规检查

### 3.1 Q-7-A 是否“偷渡”？

**结论：没有偷渡，但需要显式修订语言。** `DECISION-PACKAGE` §0/§1.1/§1.10 明确写 `resolveQuerySpec` 未批准、Q-7 需要新 ADR，且 ADR-MAP-16（DRAFT）明确不新增；Q7-A 是推荐给 Owner 的新选择，不是“已批准”。需要补充的是：Q7-A 必须在文字上明确“修订/替代 ADR-MAP-16 §2.4 的 no-new-method 非目标”，并单独取得 Owner 选择，不能把 N-4/GS/Manifest 与 Q-7 打包为默认批准。

### 3.2 Assembly AIRR 是否声称已批准装配范围或绕过 ADR-MAP-12？

**结论：没有声称已批准，但有阶段门遗漏。** DRAFT 明确 DRAFT/Owner pending，D-J 也确认不打开 Gate；OD-15 明确 ADR-G0-08 §2.3 冲突。问题在 C01：它没有处理 ADR-MAP-03 §2.6/ADR-MAP-12 §2.1 的 **AG6 实现**阶段门，D-A/D-B 仍建议批准含 Mate UI 的首切片。不能把“ADR-MAP-12 是契约批准”误读为“AG6 已前置”。

### 3.3 Query 存储与 GS op-local

- Q-7 仅文档锚点、op-local 返回 unsupported；GS-Q1 在 GS GeometryContext 内求值 op-local；两者与 ADR-MAP-06 §2.5/ADR-MAP-02 §2.2 的两层解析一致。
- N-4 的 `Feature/ParamsEnvelope`、`SketchDesign`、`VariableRow`、`Cache`、`Receipts` 放置与 `AG1-BIS-SCHEMA-BACKEND-DESIGN` 基本一致。
- 但 N-4 的 compiled refs 结论与 ADR-MAP-06 的可选持久 compiled 不一致（C07）；GS 协议片段与 shared 实际 EvalRequest 不一致（H11）。

### 3.4 Manifest / GS / Q-7 的握手

- `interfaceVersion` + `manifestHash` + `sharedPackageVersion` 与 FEATURE-MANIFEST-V0 的握手方向一致；`needs-review`/evidenceStatus 不进入语义 hash 也符合 ADR-MAP-07 的“证据不冒充语义 hash”。
- 但 ADR-MAP-07 的 per-row `contractHash` 在 decision package 中被降为 CI/conformance；需要 H04 的显式修订或纳入。
- `manifestHash` 只覆盖 frozen entries、enforce 要求 21/21 frozen：在 enforce 点与 21 条覆盖一致；shadow 与 enforce artifact 分开是合理的。

### 3.5 Sketch 与 Assembly 的 revision/undo

两份 DRAFT 都把“内容 revision”用于 base/validity，同时依赖 native `BriefcaseTxns` undo；这会产生同一类问题（C06/H07）。必须统一回答：revision 是否随 undo 回退，还是另有不可回退的 journal/op sequence；否则两个域都会在 undo 后出现 stale-base/缓存复活。

### 3.6 隐私/许可

- 未发现 DRAFT 写入私有源码路径、密钥、token 或 native 构建证据；`luban-backend`/`SketchDesignService`/`SketchV2Migration` 属于类别/符号级，但 `SketchV2Migration`/`validateAlreadyV2` 未在公开仓核验（L01）。
- 未发现新增 GPL/ACIS/TrueForm/STEP/healing/OCCT 接线或分发承诺；许可项保持 blocked。装配 DRAFT 明确 reference aligner 不是 ShengMo，正确。
- 没有发现把私有 native 细节写入公开仓；但建议在 P0-07 文档卫生复核中确认 `SketchV2Migration` 等私有服务名是否属于允许的符号级引用。

---

## 4. Stale / Unsupported Claims

> “Stale”不是指旧数字一定错误，而是指**在 2026-12-07 当前源码/契约下不能作为冻结依据**，或与已批准 ADR 不一致。

1. **`ADR-MAP-16` 是 DRAFT/Proposed（Owner/ARB 未签）**，不是已批准 ADR。`DECISION-PACKAGE` 正确标注；任何后续文本若把它当作“已批准的不新增 RPC 决定”，应改为“DRAFT 非目标 + Q-7 未批准”。
2. **`SKETCH-V2` 的 designHash “最终格式以契约评审为准”** 与 ADR-MAP-15 §3.4 已批准的 `sha256(canonicalJson)` 不一致（C08）。
3. **`SKETCH-V2` 的 `SketchDesign` 三处 sketchId 一致** 与公开 B0 的 `SketchDesign` 字段列表不一致（M06）。
4. **`SKETCH-V2` 的 `validateAlreadyV2` 函数名** 在公开仓不可核验；B0 只记录 M3 verify 的类别级行为（L01）。
5. **`DECISION-PACKAGE` §3.3 的 `EvalRequest` 片段** 不等于 shared `gs-protocol.ts` 的 `EvalRequest`/`CommandEnvelope`，也不完全等于 ADR-MAP-02 §2.2（H11）。
6. **`DECISION-PACKAGE` N4-S1 的 “additive 1.0.4”**：AG1-BIS-SCHEMA 说 1.0.4 是占位、最终由 schema ADR 定；M3 已经在 1.0.4 加入了 sketch 类。把 Query cache/receipt 再加进 1.0.4 需要明确类集/版本（H09）。
7. **`docs/parity` registry 无 `registryVersion`**：只读核对为 126 interfaces、`schemaVersion:1`、`reconciliation:"unreconciled"`、全部 `paramsVersion:0`；把它作为 manifest authoring source 时必须补版本（M09）。
8. **`AG1-B0-QUERY` 仍写 1.87.0**：当前 shared `LubanFeatureRpcInterface.interfaceVersion = 1.88.0`；DRAFT 使用 1.88.0 是正确的，源文档本身是旧值。不要把 1.87 当当前接口。
9. **`AIRR-ASSEMBLY` 的 `assemblyId`/`occurrencePath`/`seedPlacement`/`placementHash`** 与 shared/ADR-MAP-12 的 `assemblyScope`/`path`/`localPlacement`/`initialPlacement`/`solvedHash` 不一致（C04/H06）。
10. **`AIRR-ASSEMBLY` 的 `LubanIpcInterface` 1.1.0 createAssembly/listAssemblies** 是私有仓事实；公开可核验的只有 ADR-G0-08/研究文档的类别级记录“无 occurrence/Mate/BOM、无产品调用者”。DRAFT 已按类别级写，但仍不能作为公开实现证据。
11. **`AIRR-ASSEMBLY` 的 `AssemblyFastenedMateDto` 是 “shared MateDefinition 子集”** 不成立：shared `MateDefinition` 的必填 `assemblyScope`/`endpoints.auxiliary`/`dofSet`/`relationEligible` 不在 DTO 中（C04）。
12. **`AIRR-ASSEMBLY` 的 `AssemblySolveReceiptDto.solverId="reference-fastened"`** 不是 shared 已注册 solver；它是 DRAFT 自定义参考实现，不能作为产品 solver 能力（H10）。
13. **`AIRR-ASSEMBLY` 的 `AssemblyOccurrenceDto.revision: number`** 与 `assemblyRevision: string` 并存；当前 shared `MateSolveRequest` 用 string，ADR-MAP-09 用 token，DRAFT 没有统一（H07）。
14. **`AIRR-ASSEMBLY` 的 “no old assembly data”** 只对公开仓成立；若私有原型已有数据，DRAFT 已要求迁移/回滚，但不能宣称“无旧数据”作为公开结论。
15. **`DECISION-PACKAGE` 的 “registry hash not runtime write gate”** 与 ADR-MAP-07 的 `contractHash` 握手用途存在张力（H04）；不是“错误事实”，但需要明确修订而非静默改变。

**已核实的事实（不是 finding）**：
- `LubanFeatureRpcInterface.interfaceVersion = "1.88.0"`；`insertSketch/updateSketch/updateSketchConstraint` 存在；`FeatureOpResult` 只有 `ok/featureId`；`SketchSolveStateDto.status` 为 `ok|underconstrained|conflicting|failed`；`SketchDto` 有 v1.88 可选字段；`rpc-v2-write-gate` 的 `featureOpHasRpcV2Write` 只识别 `insertFeature/updateParams`；workspace-runtime Assembly 为 gated；`assemblyEdit='gated'`；shared `MateDefinition`/`AssemblyOccurrenceDefinition`/`MateSolveResult` 存在；`MATE_CATALOG.Fastened.dofs=[]`；registry 126 行；`LubanFeatureType` 21 项；shared package semver 1.0.0；contract-freeze 当前 2 个 RPC contract、无顶层 manifest。

---

## 5. 我无法核验的内容

1. 私有 `luban-backend`/modeling-server 的 `SketchDesignService`/`SketchV2Migration` 实现细节、
   `validateAlreadyV2` 真实函数名/行为、M3 迁移执行结果（公开只有类别级）。
2. 私有 Query resolver/StandaloneDb 第一切片的实现与失败码；公开只有 `AG1-B0-QUERY` 的类别级描述。
3. 私有 assembly 服务/3D solver/RPC 是否已有原型；公开仓只按 ADR-G0-08/ADR-MAP-12 的类别描述。
4. 已发布 artifact 1.85 与本地 artifact 1.86 的实际内容/签名；本评审只核对了文档声明。
5. `LubanIpcInterface.createAssembly/listAssemblies` 的私有 handler 行为；“无产品调用者”只核对了公开 web 文档。
6. Onshape live UI / DOM 证据：NR-001..010、Fastened offset 行为、Assembly 交互细节均无 live 证据。
7. `LubanCAD 1.0.4` 的最终 schema 类集/版本（公开文档明确仍是占位，需私有 schema ADR）。
8. Manifest golden hash 向量、`check-contract-freeze`/bundle 的 release 结果；未执行。
9. X-07 当前二进制/运行时组合下的实际 Assembly `GeometryPart` 写入/恢复行为；未跑真栈。
10. 任何性能、p95、并发、租约/崩溃恢复、真实 undo/redo 行为；本评审全部为静态审查。

---

## 6. 最终结论

- 三份 DRAFT **不能按现状作为 Owner 决策/实现授权**；C 级问题必须先裁决。
- 最有价值的正向点：三份 DRAFT 都没有伪造批准状态；Q-7 明确是新决定；Assembly 明确
  DRAFT 且显式登记 ADR-G0-08 冲突；Sketch 明确 X-05/X-11/S-4/NR 未关闭。
- 最需要先回答的三个问题：
  1. **Assembly 是否获准在 AG6 前落地（C01）？** 若否，AIRR 只能做 occurrence-only 原型。
  2. **v2 草图在下游消费什么（C05）？** 不允许 legacy output fallback。
  3. **revision/undo 的权威是什么（C06/H07）？** native undo 与内容 revision 必须解耦。
- 本评审不修改 DRAFT、不 commit、不 push、不 release、不改变 Gate。

---

*评审依据文件（公开、只读）：CLAUDE.md、`docs/DEVELOPMENT-RULES.md`、
`docs/architecture/ADR-MAP-01/02/03/05/06/07/08/09/12/15/16`、
`AG1-B0-QUERY-ERRATA-AND-DESIGN`、`AG1-B0-SKETCH-SCHEMA-MIGRATION`、
`AG1-BIS-SCHEMA-BACKEND-DESIGN`、`AG1-RPC-V2-WRITE-STATUS`、`EXCEPTIONS`、
`INTERFACE-FREEZE-MATRIX`、`docs/parity/part-studio-interface-registry.json`、
`docs/architecture/contract-freeze.json`、shared `rpc`/`modeling` 源码。*
