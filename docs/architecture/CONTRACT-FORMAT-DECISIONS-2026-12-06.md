# 契约格式决策包：outputRevision / paramsDigest / rowKind / OutputRef / FeatureInstancePath（2026-12-06）

> **状态：Owner approved F-01..F-05 recommendations 2026-12-06
> （owner-acting ARB，非独立 ARB/Legal）。仍不是格式冻结、不是实现授权、
> 不是 ADR/AIRR、不是 Gate 证据。**
> Owner：chenjinxian；ARB：owner-acting（非独立意见）；Legal 未参与且无相反结论。
> 本文件只新增文档；**未修改** T1-B 代码、shared 契约、`modeling-contract-freeze.json`、
> 既有 ADR/CLAUDE.md；**未 commit/push**。（2026-12-07 DOCS-CLEAN：本文件已包含在
> clean commit `728ae63aab` 中；该 commit 未 push/未 release；Gate 不变。）
> F-01..F-05 已按推荐批准；未列项仍待签。F-01/F-02 落地需 paired version bump/release；
> F-03 的 BIS mapping 由 backend 实现；F-04 已实现（`reference-target.ts` 的 D-08 B
> 方向）；F-05 待实现。签字只产生决策记录，不产生产品实现、不冻结 schema/接口、
> 不关闭 Gate、不授权发布。
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、Stage 1 未启动；许可项保持 blocked。**
>
> 日期：2026-12-06
> 任务：T1-H（契约格式决策包；仅 docs）
> **2026-12-06 补充（仅 docs）：T1-V/T1-AD 独立复核未发现 P0/P1；F-04 的 D-08 B
> 方向已在 `reference-target.ts` 实现，workspace/selection 契约（`workspace.ts`）
> 亦已实现（T1-Y/T1-AB）；F-01..F-05 已按推荐批准（§6.2），落地状态见 §0.4/§6.2；
> T1-AD P2 债务见 §0.5。**
> 输入（只读）：`luban-cad/packages/shared/src/modeling/{history-contract,params-envelope,identity,mate,gs-protocol,feature}.ts`
> 及其 tests；ADR-MAP-02/03/04/08；`AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`；
> `AG1-CONTRACT-HARDENING-2026-12-06.md`；`CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`；
> `INTERFACE-FREEZE-MATRIX.md`；`docs/architecture/modeling-contract-freeze.json`；
> `scripts/check-modeling-freeze.mjs`。

---

## 0. 范围、效力与决策上下文

### 0.1 本文件回答什么

| 编号 | 格式项 | 冲突双方 |
|---|---|---|
| F-01 | `outputRevision` 的统一类型 | T1-B `number` / GS+Interop+query `string` / AG1-BIS `int` |
| F-02 | `paramsDigest` 的统一格式 | T1-B `sha256:<64hex>` / AG1-BIS 裸 `sha256Hex` |
| F-03 | `HistoryRow.rowKind` 与 BIS `Feature.rowKind` / `VariableRow` 的映射 | T1-B 9 类 / BIS 3 类 + 独立变量行 |
| F-04 | `OutputRef` 是否进入 `PersistentRef` 联合 | T1-B companion + FeatureRef bridge / CH-Q1-01 的 V2 联合 |
| F-05 | `FeatureInstancePath` 与 `metadata.featurePath` 收敛；`rollback-clipped` 命名 | T1-B `segments` / AG1 设计 `steps` / metadata 扁平数组 |

### 0.2 决策上下文（登记文件已记录）

`docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` §4.1/§4.4 已记录
Owner 2026-12-06 按推荐解批准 **D-01..D-11**；D-12 按登记立场仅作 Phase B 前置门禁，
签署时点不构成 AIRR/ADR-MAP-15 批准（**同日后续 Owner 已通过 OD-01..OD-05 另行批准
ADR-MAP-15 与四份 AG1 AIRR，见 `AG1-OWNER-DECISION-PACKET-2026-12-06.md`**）。
其中与本文件直接相关的口径为：

- **D-08 选 B**：保持 `PersistentRef` 为实体/特征引用联合；`OutputRef` 作为独立 canonical 类型，
  需要同时引用实体与输出的 API 使用显式 `ReferenceTarget` 包装；不要把 `OutputRef` 塞进
  `PersistentRef` 单一联合。
- **D-03 / D-05 选 A**：history-ordered 执行；`historyPosition` 是语义执行序；`orderKey` 只作
  显示/兼容。
- **D-06 选 A**：`shared` 只承载契约；`feature-executor.ts` 等运行引擎为 reference-only oracle，
  不是生产权威，也不得成为第二套历史/求值权威。

**本文件按上述登记口径收敛选项，但不改写登记文件；F-01..F-05 由 Owner 2026-12-06
按推荐单独签字（§6.2），不是由 D-01..D-11 的签字推定。** `outputRevision` 类型、
`paramsDigest` 格式、`HistoryRow`↔BIS 映射、路径收敛与命名统一**已按推荐批准**；
D-08 只决定了“不并入单一联合”这一项；canonical `OutputRef` 的字段形状、去重顺序和
迁移批次按本文件推荐落地，仍需实现门与版本 bump。

### 0.3 效力顺序与阅读规则

1. 本文件 F-01..F-05 已按推荐获 Owner 2026-12-06 批准（§6.2）；未列项仍待签。
2. 若与已批准 ADR/登记冲突，**以已批准原文为准**；本文件只给格式选项与实施建议。
3. 签字只产生决策记录，不产生产品实现、不冻结 schema/接口、不关闭 Gate、不授权发布。
4. 任何实现仍需 AIRR/ADR、版本 bump、双端同发布、旧 fixture 与真栈证据。
5. 本文原始审计为**只读**结论，未运行测试；2026-12-06 补充的 shared 全量测试结果
   （**决策时点** **43 files / 1363 tests**；更早记录时点 41/1303）见
   `AG1-PHASE-B-STATUS-2026-12-06.md`。**2026-12-07 DOCS-CLEAN3 后实测当前为
   47 test files / 1620 tests（modeling 34 files / 1236 tests；freeze
   `35b19c43…`、clean bundle `15c234d9…`，source `0e04e95d…` clean，ci/release
   PASS；2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）；R1-FIX 47/1619 与 R1 clean `745410db…`/`36df28a2…`、
   DOCS-CLEAN 的 46/1578、`c62d1a58…`、`a59829b6…` 与 43/1363（决策时点）、
   FIX3 46/1574 均为历史，不作为当前值。**
   不改变本文“批准不等于实现完成/证据”的性质。

### 0.4 结论摘要（F-01..F-05 已按推荐批准，2026-12-06）

| 项 | 推荐（Owner 2026-12-06 批准） | 状态 |
|---|---|---|
| F-01 | branded 正整数 `OutputRevision`（1..BIS int 上界）；canonical JSON/BIS 用 number；GS/Interop/query 的 string 只作显式 wire/legacy codec | **Owner approved 2026-12-06**；落地需 paired version bump/release |
| F-02 | `paramsDigest` 统一为 `sha256:<64 lowercase hex>`；裸 64hex 仅作 `sha256Hex` 原语与 `queryHash` 等明确 raw hash 例外 | **Owner approved 2026-12-06**；落地需 paired version bump/release |
| F-03 | T1-B 9 类为唯一逻辑 rowKind；BIS `Feature.rowKind` 3 值只作存储判别；所有行锚点持久 `rowId`/`historyPosition`/`historyRowKind`；`import` 映射为逻辑 `feature` | **Owner approved 2026-12-06**；BIS mapping 由 backend 实现 |
| F-04 | 保持 `PersistentRef` 14-kind 不变；canonical `OutputRef` companion + 显式 `ReferenceTarget` + FeatureRef 桥；合并 mate/metadata/query/GS/Interop 形态（D-08 B 已定方向，已在 `reference-target.ts` 实现；workspace/selection 契约亦已实现） | **Owner approved 2026-12-06**；已实现 |
| F-05 | T1-B `segments` 为唯一富路径；metadata `featurePath` 为 identity 投影并统一 key；`rollback-clipped` 为 canonical 拼写 | **Owner approved 2026-12-06**；待实现 |

### 0.5 T1-V/T1-AD 复核结论、F-04 与 workspace 实施状态（2026-12-06 补充）

- 独立复核链：T1-I（4 P0/3 P1）→ T1-N/T1-O 修复 → T1-R（新 P0/P1）→ T1-S 修复 →
  T1-T（2 P1）→ T1-U 修复 → T1-V：未发现 P0/P1 → T1-Y 新增 `workspace.ts`
  （52 初始用例）→ T1-AA 复核 → T1-AB 修复 5 P1（shared 记录时点 1303 tests；
  INT 时点 1363；2026-12-07 DOCS-CLEAN3 当前 1620（R1-FIX 1619；G6-FIX 1578、FIX3 1574 为历史）；
  workspace/selection 硬化到 `map-typed-workspace-selection/2`）→ T1-AC lint
  0 errors / 0 warnings → **T1-AD：未发现 P0/P1**。
- T1-V 保留 P2 债务：`RefScope` 的 `changesetId`/`namedVersionId`/`configId` 仍只做
  非空校验；query 反向 adapter 可能产出 query 解析器拒绝的 ref；`gs-protocol`
  的 `parseGsJsonValue` 未拒绝 sparse array / `Date` / `Map`。这些不改变 F-01..F-05
  的批准状态，也不构成实现完成证据。
- T1-AD 保留 P2 债务：`persistentRefToSelectionRef` 反向恢复静默丢弃
  `mateConnector.ownerFeatureInstanceId`；`makeSelectionDomain` 缺省 `configContext`
  未归一且 `domainKey` 与 `configsEqual` 语义不一致；`toDisplayText` 在 7 个模块重复
  且畸形值错误文本变化；root shared `export *` 下 modeling `SketchExternalRef` 被
  RPC 同名导出遮蔽（既有）；~~contract bundle 仍 dirty~~（2026-12-07 DOCS-CLEAN
  在 clean commit `728ae63aab` 上生成 `a59829b6…`；R1/R1-FIX 曾再次 dirty
  `37a9504c…`（历史）；R1 clean `36df28a2…`/`745410db…` 为历史 clean 时点；
  当前 DOCS-CLEAN3 在 clean commit `0e04e95d…` 上重生成 clean `15c234d9…`，
  ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）。这些同样不改变
  F-01..F-05 的批准状态与各项落地状态。
- **F-04（D-08 B 方向）已在 `reference-target.ts` 实现**：显式
  `ReferenceTarget = PersistentRefTarget | OutputRefTarget`，严格 PersistentRef/scope
  解析，以及 mate/metadata/GS/Interop/query 只读 adapter。F-04 实施格式包已由
  Owner 2026-12-06 按推荐批准（§6.2），但该实现**仍不是格式冻结**：canonical 字段
  形状、迁移批次与跨模块收敛仍需实现门与版本 bump。
- **workspace/selection 契约已在 `workspace.ts` 实现**（T1-Y/T1-AB，
  `map-typed-workspace-selection/2`）：DocumentLocator/DocumentRef、TypedWorkspaceRef、
  LubanTab/TabDirectory、WorkspaceModule descriptor、SelectionRef/SelectionDomain
  适配；它复用 `reference-target.parseStrictPersistentRef`，但**同样不构成格式冻结
  或 F-04 落地证据**，也未接 RPC/BIS 持久化。
- F-01/F-02/F-03/F-05 已由 Owner 于 2026-12-06 按推荐批准（§6.2）；各项落地状态
  不同。`reference-target.ts` 的 revision codec 默认是 canonical decimal
  `DEFAULT_OUTPUT_REVISION_WIRE_CODEC`；调用方提供的 `OutputRevisionWireCodec` 也被强制
  约束在 canonical wire 域（decode/encode 前后均按 `^[1-9][0-9]*$` 与
  `1..OUTPUT_REVISION_MAX` 复核），不再是宽松逃生口（T1-AO）。F-02 digest 前缀不在
  `reference-target.ts` 范围内；F-05 的 metadata 投影显式报告 omitted 字段，不宣称无损。
- 本文 §0.4/§6.2 同时记录 Owner 2026-12-06 批准与各项落地状态；批准不等于实现完成。

---

## 1. F-01 `outputRevision` 统一类型

### 1.1 事实

| 位置 | 当前形态 | 关键约束/缺口 |
|---|---|---|
| `luban-cad/packages/shared/src/modeling/history-contract.ts:237-245` | `OutputRef.outputRevision: number` | 文档与测试明确 positive integer；`parseOutputRef` 只检查 `Number.isInteger(value) && value >= 1`（`history-contract.ts:851-857`），**未限制 safe integer 或 BIS int32 上界** |
| `history-contract.ts:257-275`、`284-298` | `expectedOutputRevision`、`lastHealthyOutputRevision`、`failedRevision`、`cursorRevision`、`sinceRevision` 均为 `number` | 同属逻辑 revision 词汇，但缺少统一 branded 类型 |
| `luban-cad/packages/shared/src/modeling/mate.ts:989-996` | `OutputRef.outputRevision: number` | `parseMateConnectorOutputRef` 要求 positive integer（`mate.ts:1097-1099`）；`expectedOutputRevision` 必须等于它（`mate.ts:1186-1198`） |
| `luban-cad/packages/shared/src/modeling/metadata.ts:330-336` | `outputRevision` 要求 **non-negative** integer | 允许 `0`，与 T1-B 的 `>= 1` 不一致；`BomMinimumLine.outputRevision` 为 number（`metadata.ts:1594`） |
| `luban-cad/packages/shared/src/modeling/assembly.ts:2349-2366` | `outputRevision` 要求 non-negative integer | 且必须等于 `outputRef.outputRevision`；同样允许 `0` |
| `luban-cad/packages/shared/src/modeling/query.ts:62` | `OutputRevisionId = PersistentId`（即 `string`） | `FeaturePersistentRef.outputRevision?: OutputRevisionId`（`query.ts:134-141`）——查询契约里已有 string 形态的 revision pin |
| `luban-cad/packages/shared/src/modeling/gs-protocol.ts:681-710` | `GsOutputRef.outputRevision: string` | `parseGsOutputRef` 只要求 non-empty string；`GsOp.outputRevision` 亦为 string（`gs-protocol.ts:1375-1391`），`parseOpPlan` 只做字符串唯一性检查（`1621-1639`） |
| `luban-cad/packages/shared/src/modeling/interop.ts:3084-3090` | `InteropOutputRef.outputRevision: string` | `validateInteropOutputRef` 只要求 non-empty string 且拒绝 head-like（`3140-3169`）；`OutputRevisionStore.keyOf` 把 string 放入 stable key（`3221-3233`） |
| `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md:292-293`、`:360`、`:724`、`:435` | `FeaturePort.currentOutputRevision`(int)、`BodySolid.outputRevision`(int)、`OutputRevision.outputRevision`(int)；§2.11.1 明确“正整数，单调” | EC `int` 为 32-bit signed；设计未给上界/溢出行为 |
| ADR-MAP-02 §2.3、ADR-MAP-03 §2.3、ADR-MAP-08 §2.8 | `outputRevision` 是逻辑 revision，不是 content hash；MS 分配，GS 只回显 | 未规定 wire 类型；`content hash` 只做完整性/去重 |
| `AG1-CONTRACT-HARDENING-2026-12-06.md` CH-N2-01 | `OutputRef.outputRevision` 由 MS **唯一**分配；GS 只读回显 | 与 BIS 设计一致，支持“单调正整数”语义 |

**结论性事实**：数值形态是语义主流（T1-B、mate、metadata、assembly、AG1-BIS 均为数字），
string 只出现在参考/传输契约（query、GS、Interop）；且三处数字校验的边界不一致
（T1-B `>=1`、metadata/assembly `>=0`、均未限制 BIS int 上界）。这不是“谁对谁错”，而是
**语义类型与 wire 编码未分层**。

> **实现状态（2026-12-06 T1-AO）**：上表是决策时快照。当前 `history-contract.ts` 已提供
> branded `OutputRevision` 与严格 `parseOutputRevisionWire`；`mateConnectorRefFromRecord`
> 会重新走 `parseMateConnectorRef`；`metadata`（含 PMI/source/gold）与 `assembly` 已使用
> `isOutputRevision`；`query.FeaturePersistentRef.outputRevision`、`parseGsOutputRef`/OpPlan/
> provenance 与 `validateInteropOutputRef` 已按 §1.3 规则 3 接受 canonical wire only。
> 本节其余内容保留为决策依据，不代表这些实现已验证格式冻结。

### 1.2 选项

| 方案 | 内容 | 优点 | 缺点 |
|---|---|---|---|
| A. 纯 `number` | 所有契约统一 `number` | 改动最小；JSON/BIS 直接 | 无 nominal typing，易与 `historyPosition`/`failedRevision`/`definitionVersion` 混用；边界仍散落 |
| B. `string` | 所有契约统一 string | 便于 transport 任意 revision 标签；GS/Interop/query 不改 | BIS 设计是 int；失去天然排序/单调；允许 `"head"`/`"1.0"`/`"01"` 等非规范形态；T1-B/mate/metadata/assembly 全改，面更大 |
| C. branded 正整数 + wire codec | 语义层 `OutputRevision = number & brand`；JSON/BIS 用 number；GS/Interop/query 的 string 只作显式 wire/legacy 编码 | 单一语义类型；保留单调/比较；brand 防混用；BIS int 直接；wire 兼容可控 | 需要新增 validator/codec；GS/Interop/query 的 string 要么改类型、要么明确标注为 wire |

### 1.3 推荐（Owner 2026-12-06 批准）

**推荐 C：语义层使用 branded 正整数，canonical JSON/BIS 使用 number，string 只允许作为
显式 wire/legacy 编码。**

```ts
declare const outputRevisionBrand: unique symbol;

/** 1..OUTPUT_REVISION_MAX；不是 content hash，不是 changeset id。 */
export type OutputRevision = number & {
  readonly [outputRevisionBrand]: 'OutputRevision';
};

/** 当前 BIS `int` 为 32-bit signed；若改为 long，需版本化提升。 */
export const OUTPUT_REVISION_MAX = 2_147_483_647;

export function parseOutputRevision(value: unknown): OutputRevision;
export function formatOutputRevisionWire(value: OutputRevision): string; // 十进制、无前导零
export function parseOutputRevisionWire(value: unknown): OutputRevision;
```

规则：

1. **值域**：`1..OUTPUT_REVISION_MAX`；必须是 `Number.isSafeInteger` 且不超过 BIS 上界；
   禁止 0、负数、小数、`NaN`、`Infinity`、非 safe integer、超过上界。溢出以
   `output/revision-exhausted` fail-closed，**禁止回绕**。
2. **canonical 序列化**：JSON number；BIS `int`（或按私有 schema ADR 提升为 `long`）；
   不得持久化 string 形态的 revision。
3. **wire codec**：GS/Interop/query 的 string 若保留，必须是 canonical 十进制
   `^[1-9][0-9]*$` 且在上界内；拒绝 `"0"`、`"-1"`、`"+1"`、`"01"`、`"1.0"`、`"1e3"`、
   `" 1 "`、`"head"`、`"latest"`、空串。解析后立即转为 `OutputRevision`。
4. **一致性**：`expectedOutputRevision`、`lastHealthyOutputRevision`、`failedRevision`、
   `cursorRevision`、`sinceRevision` 采用同一值域规则；history 的 `historyPosition` 仍是
   另一个类型/语义（不得互换 brand）。
5. **权威**：`outputRevision` 只由 MS 在写回事务内按逻辑输出单调分配（CH-N2-01）；
   GS 只回显；UI/Agent 不得生成；不匹配的 manifest 拒绝且零写。
6. **CAS**：`outputRevision` 永不进入 content locator/CAS key；content hash 只做完整性/去重。
   `Interop.OutputRevisionStore.keyOf/putRevision` 现以 canonical decimal wire 作为唯一
   revision key 形态；非 canonical 值拒绝，不得同时存在两种 key。若未来改用 number，
   必须定义 canonical decimal re-key，不得双形态共存。
7. **RPC**：当前 `LubanFeatureRpcInterface` 未暴露该字段；未来暴露时使用 JSON number，
   不新增 REST DTO。

### 1.4 迁移与回滚

1. 在 shared 新增 `OutputRevision`/validator/codec，作为 additive 类型；T1-B 现有
   `number` 字段先不改名，只收紧校验（safe integer + 上界 + `>=1`）。
2. GS/Interop/query 的 string 字段：先由 adapter 在边界做 canonical 十进制转换；若要改
   契约类型，另开版本化变更（不混入本文）。
3. AG1-BIS 设计把 `int` 字段改为同一值域；私有 schema ADR 决定 int/long 与溢出错误码。
4. metadata/assembly 的 `>=0` 校验收紧为 `>=1`；旧数据中 `0` 视为非法并按结构化错误处理，
   不做静默修正。
5. `Interop.OutputRevisionStore` 的 string key 需 re-key 或双读一次；参考 fixture 更新；
   无产品数据迁移（该模块未接产品路径）。
6. **Legacy Interop 入口（T1-AO 登记）**：标准 `validateInteropOutputRef`、
   `OutputRevisionStore.keyOf/putRevision`、GS `parseGsOutputRef`/OpPlan/provenance 与
   query `FeaturePersistentRef` 只接受 canonical wire；`"1"` 与 `"01"` 不可能成为两个 key。
   旧的非 canonical Interop revision 只能经显式命名的
   `importLegacyInteropOutputRef(ref, { revisionAliases })` 导入：alias 必须逐条给出且目标
   为 canonical、in-range revision；缺失/非法 alias fail-closed。该入口不用于标准读写路径，
   不做 `Number()`、trim、大小写折叠或前缀猜测。参考 fixture 已改为 canonical 值。
7. **回滚**：关闭 string 接受开关，回到上一 wire adapter；BIS 已存 int 不受影响；
   string-keyed 参考记录需显式重建，不得写回两种形态；不做 schema downgrade。

### 1.5 影响面

- shared：`history-contract.ts`、`mate.ts`、`metadata.ts`、`assembly.ts`、`query.ts`、
  `gs-protocol.ts`、`interop.ts`；`modeling-contract-freeze.json` 的 sourceHash 会变化。
- RPC：暂无直接字段；未来 FeatureOp/查询响应若暴露，JSON number。
- JSON：number；禁止 string revision 持久化。
- BIS：`int`（或 `long`）；schema ADR 决定；MS 单调分配。
- GS：wire 可保留 string，但必须在 MS 边界通过 codec；GS 不得分配/比较裸字符串大小。
- CAS：不相关；revision 不是 locator/hash。
- Freeze：实现变更必须同 PR 更新 `modeling-contract-freeze.json` 与 contract bundle；
  `check-modeling-freeze.mjs --update` 不在 CI 运行。

### 1.6 审批主体

- **Owner+ARB**（契约语义/P0-07；ARB 当前为 owner-acting，非独立意见）。
  **Owner 2026-12-06 已按推荐批准 F-01；ARB owner-acting 同 Owner。**
- BIS `int`/`long` 与溢出行为：私有 schema ADR/ARB。
- **Legal：不需要**（不涉及许可/分发）。

### 1.7 验收测试

| ID | 场景 | 期望 |
|---|---|---|
| OVR-01 | T1-B `OutputRef` 1、`OUTPUT_REVISION_MAX` | 接受并 round-trip |
| OVR-02 | 0、-1、1.5、NaN、Infinity、`2^53`、`>MAX` | 结构化拒绝 `output/invalid-revision` |
| OVR-03 | wire `"1"`、`"2147483647"` | 接受并转为 number |
| OVR-04 | wire `"0"`、`"01"`、`"+1"`、`"1.0"`、`"1e3"`、`"head"`、空串 | 拒绝；head 不得回退 |
| OVR-05 | MS 同一逻辑输出连续分配 | 严格单调；不跨输出复用；溢出 fail-closed |
| OVR-06 | GS manifest 回显与 MS 分配不一致 | 拒绝整个 manifest、零写 |
| OVR-07 | `OutputRevisionStore` key | 只接受 canonical wire；同一 revision 得到同一 canonical key；`"01"` 等非 canonical 值拒绝，不产生第二个 key；旧 legacy label 仅经显式 alias 导入 |
| OVR-08 | CAS locator/content hash | 不包含 revision；不同 revision 可共享同一内容 locator |
| OVR-09 | query `FeaturePersistentRef.outputRevision` 转换 | 不静默丢弃；能转 canonical `OutputRef` 或用结构化错误要求先解析 |
| OVR-10 | legacy string 文档读取 | 只读并归一化；新写只写 number |

---

## 2. F-02 `paramsDigest` 统一格式

### 2.1 事实

| 位置 | 当前形态 | 关键约束/缺口 |
|---|---|---|
| `luban-cad/packages/shared/src/modeling/params-envelope.ts:89-96`、`:137` | `paramsDigest` 为 `sha256:<64 lowercase hex>` | `PARAMS_DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/` |
| `params-envelope.ts:201-205`、`:224` | `computeParamsDigest`/`buildParamsEnvelope` 返回 `sha256:${sha256Hex(stableStringify(parsed))}` | 前缀由 T1-B 添加；`sha256Hex` 本身返回裸 hex |
| `params-envelope.ts:259-272` | 写入/读取时重算并**精确相等**比较 | 不匹配 `params-envelope/digest-mismatch`；不接受裸 hex |
| `luban-cad/packages/shared/src/modeling/query.ts:1182-1185`、`:1191` | `stableStringify` 键排序、省略 `undefined`、数组保序、拒绝非有限数；`sha256Hex` 返回裸 hex | canonical JSON 规则已实现 |
| `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md:815-827` | `ParamsEnvelopeJson.paramsDigest: string` | 未写格式 |
| 同文件 `:912-929`（§3.6） | `sha256Hex = lowercase hex(SHA-256(UTF8(canonicalJson(value))))`；`paramsDigest/designHash/manifestDigest/queryHash/queryResolutionDigest = sha256Hex(...)` | **裸 hex**；但同文件 `:898` 的 locator 用 `sha256:<64hex>`，`gs-protocol` 的 `queryResolutionDigest` 也要求前缀——设计自身不一致 |
| shared 其他模块（`recipe.ts:119-123`、`command.ts:527/877`、`expression-v2.ts:517-520`、`pdm.ts:215/334`、`gs-protocol.ts:114-115/239-249/299-304`） | 多数持久/协议 digest 使用 `sha256:<64hex>` | 前缀是 shared 的实际主流；`sha256Hex` 只是底层原语 |
| `gs-protocol.ts:227-237` | `expectRawHash` 只接受裸 64 hex | `queryHash` 在 GS OpPlan 中是**裸 hash** 的既定例外 |

**结论性事实**：T1-B 的 `paramsDigest` 与 shared 多数 digest 使用前缀；AG1-BIS §3.6 的
`sha256Hex` 是裸 hex 的**底层函数**，但被误写成所有 digest 的统一输出。二者混用会导致：
同一 params 产生两种合法字符串；比较/唯一性/缓存键分裂；读 T1-B 写入的文档时 AG1-BIS
校验器失败，反之亦然。

### 2.2 选项

| 方案 | 内容 | 优点 | 缺点 |
|---|---|---|---|
| A. 统一前缀 `sha256:<64hex>` | `paramsDigest` 及同类持久 digest 全部带前缀 | 自描述算法；与 T1-B/shared 主流一致；未来算法可扩展；BIS string 无类型变化 | 需要修正 AG1-BIS §3.6；字符串更长 |
| B. 统一裸 64hex | 全部裸 | 紧凑；与 `sha256Hex` 原语一致 | 无算法标识；与 T1-B/多数 shared 冲突；未来升级难；容易被 base64/大写混入 |
| C. 双读双写 | 两者都接受/都写 | 迁移期看似平滑 | 同一 digest 两种表示；比较/唯一键分裂；长期债务，不推荐 |

### 2.3 推荐（Owner 2026-12-06 批准）

**推荐 A：`paramsDigest` 的唯一 canonical 形式是 `sha256:<64 lowercase hex>`；裸 64hex
只允许作为 `sha256Hex()` 原语的返回值，以及明确声明为 raw hash 的既有字段（如
`queryHash`）使用。**

规则：

1. **计算**：`paramsDigest = "sha256:" + sha256Hex(stableStringify(params))`。`params` 是
   完整 canonical JSON 对象，**包含** `unknownKeyPolicy:"passthrough"` 保留的未知键；
   **不包含** `paramsDigest` 自身与信封控制字段。任何 unknown-key 变化都会改变 digest。
2. **存储**：BIS `ParamsEnvelope.paramsDigest` 存前缀字符串；`paramsJson` 存 canonical JSON。
   T1-B `ParamsEnvelope.paramsDigest` 同形。不得存储裸 hex，不得存储两种。
3. **比较**：先按 `^sha256:[0-9a-f]{64}$` 严格校验，再做精确字符串相等；不做 trim、
   不做大小写折叠、不把裸 hex 与前缀形式视为相等。比较失败即
   `params-envelope/digest-mismatch`，零写。
4. **用途**：digest 只做完整性/缓存键，**不是身份、不是 CAS locator、不替代 OutputRef**。
5. **算法标签**：前缀即算法标签；v2 只接受 `sha256`。未来算法变更必须 bump 契约版本，
   不得在同版本内静默接受 `sha512:` 等。
6. **同类字段**：`designHash`、`manifestDigest`、`queryResolutionDigest`、contentHash、
   recipeHash、PDM checksum 使用前缀；**`queryHash` 保持裸 64hex**（GS `expectRawHash`
   与既有 QuerySpec 契约），这是明确例外，不得用“统一前缀”误改。
7. **迁移**：AG1-BIS 是 design-only，尚无产品数据；直接把 §3.6 的 `paramsDigest` 改为
   前缀形式，无需双读。若存在按该设计写入的旧 fixture/草稿，读 adapter 可在
   `legacyBareParamsDigest` 开关下接受裸 hex，**仅当重算完全一致**时在内存归一化为前缀；
   新写永远前缀，禁止双写。

### 2.4 迁移与回滚

1. 修正 AG1-BIS §3.6 的 digest 分类：`ContentDigest = sha256:<64hex>`；`RawHash = 64hex`
   （仅 `queryHash` 等内部 hash 输入）。
2. 增加 golden vectors：空对象、Unicode、浮点、数组、未知键 passthrough、嵌套。
3. 旧裸 digest 只读 adapter 默认关闭；打开时只接受重算一致的裸 hex；关闭即回到严格前缀。
4. **回滚**：关闭 legacy bare 开关；已写入的前缀 digest 保持可读；不回写裸 hex；
   不做 schema downgrade。

### 2.5 影响面

- shared：`params-envelope.ts`、相关 tests、`modeling-contract-freeze.json`（若代码变更）。
- AG1-BIS 设计文档：§3.1/§3.6 的格式说明与 fixtures。
- BIS：`paramsDigest` 仍是 string，无类型变化；`paramsJson` canonical 规则不变。
- RPC/JSON：无新增 RPC；JSON 字段为前缀字符串。
- CAS：digest 不能作为 locator；contentHash 仍独立。
- 其他 digest 的边界：必须明确 `queryHash` 裸 hex 例外，避免误伤 GS/Query 契约。

### 2.6 审批主体

- **Owner+ARB**（P0-07 契约格式；ARB 当前为 owner-acting）。
  **Owner 2026-12-06 已按推荐批准 F-02；ARB owner-acting 同 Owner。**
- **Legal：不需要**。

### 2.7 验收测试

| ID | 场景 | 期望 |
|---|---|---|
| PD-01 | `computeParamsDigest` 输出 | 匹配 `^sha256:[0-9a-f]{64}$` |
| PD-02 | 同一 params 不同键序 | digest 相同 |
| PD-03 | 未知键 passthrough 前后 | digest 覆盖未知键，round-trip 不丢键 |
| PD-04 | 裸 64hex 写入 | 拒绝 |
| PD-05 | 大写 hex / 缺前缀 / 多余空白 | 拒绝 |
| PD-06 | 篡改 params | 重算不匹配，fail-closed |
| PD-07 | `queryHash` | 仍为裸 64hex，不被前缀规则改写 |
| PD-08 | legacy bare 开关 | 仅重算一致时接受并归一化；新写仍前缀 |

---

## 3. F-03 `HistoryRow.rowKind` 与 BIS 存储映射

### 3.1 事实

| 位置 | 当前形态 | 关键约束/缺口 |
|---|---|---|
| `history-contract.ts:87-97` | `HISTORY_ROW_KINDS` 9 类：`feature`, `sketch`, `plane`, `variable`, `queryVariable`, `compositePart`, `derived`, `mateConnector`, `directEdit` | 这是 T1-B 的唯一逻辑 row kind；`HistoryRow.rowKind` 使用它 |
| `history-contract.ts:102-108` | 5 个状态：`active/pending/faulted/suppressed/rollback-clipped` | 与 BIS 的 `rowStatus` 命名冲突（见 F-05） |
| ADR-MAP-08 §2.4（`docs/architecture/ADR-MAP-08-...md:101-117`） | 7 个行族：普通 feature/sketch/plane；variable；query variable；composite part；Derived；mate connector；direct edit | T1-B 把第一行拆成 3 个，共 9 类 |
| `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md:292` | `Feature.rowKind` 只有 `feature/directEdit/import` | 缺少 sketch/plane/compositePart/derived/mateConnector 的显式存储值 |
| 同文件 `:297` | `VariableRow` 是独立元素，`variableKind` 为 `variable/queryVariable` | 变量行有自己的 `rowId`/`historyPosition`，但不是 Feature 行 |
| 同文件 `:294` | `DirectEdit` 是 `Feature` 子类 | 同时用子类和 `rowKind=directEdit` 表达同一事实，存在双写风险 |
| 同文件 `:292` | `Feature` **没有 `rowId`**，只有 `featureInstanceId` | T1-B `HistoryRow.rowId` 是独立 opaque 行身份；BIS Feature 缺少对应字段 |
| `feature-executor.ts:267` | `HistoryRowKind = "feature" \| "direct-edit"` | reference runtime 只有 2 类，且用 `direct-edit`（连字符） |
| `feature-executor.ts:291` | `RowHistoryStatus = "active" \| "suppressed" \| "rollback-clipped"` | 只有 3 态；T1-B 有 5 态 |
| `luban-cad/packages/shared/src/modeling/feature-executor.test.ts:536-546` | 断言 `rollback-clipped` | 现有参考测试使用 kebab-case |

**结论性事实**：逻辑历史与 BIS 存储是两层，不是两套历史；但当前缺少
(a) 一个覆盖所有行锚点的 `rowId`，(b) 一个全局 `historyPosition` 命名空间，
(c) 一个把 9 类逻辑 row kind 与 Feature/VariableRow/Sketch 锚点对齐的冻结映射。
若直接把 BIS `Feature.rowKind` 当逻辑 row kind，会丢 6 类；若为每类建独立历史表，会形成
两套历史。

### 3.2 选项

| 方案 | 内容 | 优点 | 缺点 |
|---|---|---|---|
| A. 把 BIS `Feature.rowKind` 扩成 9/10 值 | 让 BIS 直接存逻辑 row kind | 查询直接；少一层投影 | `Sketch`/`VariableRow` 不是 Feature，仍需第二套字段；`import` 是否算第 10 类需改 ADR-MAP-08；与元素类语义重复 |
| B. 存储判别 + 逻辑 kind 显式持久 | Feature 保留 3 值存储判别；在所有行锚点增加 `historyRowKind`（T1-B 9 值）；VariableRow 用 `variableKind` 校验一致；`rowId`/`historyPosition` 全局唯一 | 一个逻辑词汇；存储类与逻辑类解耦；可验证；不建第二套历史 | 需要 additive schema 属性；需要一致性校验 |
| C. 纯投影推导 | 不存逻辑 kind，按元素类 + `interfaceId`/outputKind 推导 | 不改 schema | 多输出 feature 或 definition 变化时歧义；无法 fail-closed；UI 与后端可能推导不同 |

### 3.3 推荐（Owner 2026-12-06 批准）

**推荐 B：一个逻辑词表（T1-B 9 类）+ 存储判别（Feature 3 值）；所有行锚点显式持久
`rowId`、`historyPosition` 与 `historyRowKind`（9 值）；`VariableRow.variableKind` 必须与
`historyRowKind` 一致。`import` 是 BIS 存储子类型，不是第 10 个逻辑 kind。**

#### 3.3.1 映射表

| T1-B `rowKind` | BIS 存储锚点 | BIS 存储判别 | 持久逻辑字段 | 序列化/备注 |
|---|---|---|---|---|
| `feature` | `Feature` | `rowKind=feature` | `historyRowKind=feature` | `featureInstanceId` + definition + ports |
| `directEdit` | `DirectEdit`（`Feature` 子类） | `rowKind=directEdit` | `historyRowKind=directEdit` | 子类与 `rowKind` 必须一致；不得只存其中一个 |
| `sketch` | `Sketch` 元素 + 行锚点元数据 | 元素类 `Sketch` | `historyRowKind=sketch` | 不是 Feature 行；`rowId`/`historyPosition` 必需 |
| `plane` | `Feature`（datum/plane feature） | `rowKind=feature` + 输出 kind `plane` | `historyRowKind=plane` | 若未来有独立 plane 元素，按同一逻辑字段映射 |
| `variable` | `VariableRow` | `variableKind=variable` | `historyRowKind=variable` | `inputs`/`outputs` 可为空；依赖按位置/名称，不强行造 port |
| `queryVariable` | `VariableRow` | `variableKind=queryVariable` | `historyRowKind=queryVariable` | `queryJson=QuerySpec`；不展开静态集合 |
| `compositePart` | `Feature` + `Part`/`BodySet` | `rowKind=feature` + `Part.composite=true` | `historyRowKind=compositePart` | 独立 `PartId`；不是显示分组 |
| `derived` | `Feature`（Derived 定义） | `rowKind=feature` + definition/interface | `historyRowKind=derived` | 跨上下文 pin + merge map |
| `mateConnector` | `Feature` + `FeaturePort(kind=mateConnector)` | `rowKind=feature` + output kind | `historyRowKind=mateConnector` | 一等 typed output；owner/attachTo query lineage |
| （BIS `import`） | `Feature` | `rowKind=import` | `historyRowKind=feature` | **不新增第 10 个逻辑 kind**；`origin=imported` 由 definition/provenance 表达；UI 可显示 Import |

> 若 Owner 决定把 `import` 升为第一等逻辑行族，必须显式修订 ADR-MAP-08 §2.4 并 bump
> `HISTORY_CONTRACT_VERSION`；本文不推荐在本轮引入第 10 类。

#### 3.3.2 序列化规则

1. **唯一逻辑词汇**：API/JSON/UI 只出现 T1-B 9 类；`import` 不得出现在 `HistoryRow.rowKind`。
   BIS `Feature.rowKind=import` 只能投影为 `historyRowKind=feature`。
2. **唯一历史序**：每个 workspace 只有一个 `historyPosition` 命名空间；`Feature`、
   `DirectEdit`、`Sketch`、`VariableRow` 的 `historyPosition` 必须全局唯一；
   MS 在写事务内校验，不得按元素类型各排一套。
3. **唯一行身份**：`rowId` 是 opaque、workspace 作用域、永不复用；禁止用
   `FeatureTreeEntry.id`、`ECInstanceId`、数组下标或 `historyPosition` 代替。BIS Feature
   当前缺 `rowId`，必须 additive 增加；`VariableRow` 已有。
4. **状态**：`HistoryRow.status` 是 5 态有效状态；BIS `rowStatus` 存储同名 5 态（命名见 F-05）。
   `historyRowKind` 不替代 status。
5. **输入/输出边**：Feature-backed 行使用 `FeaturePort`/`PortDrivesPort`；VariableRow 的
   依赖由 `historyPosition` + 名称可见性表达，**不得**为了统一而伪造 FeaturePort；
   `HistoryRow.inputs/outputs` 对变量行可为空。
6. **DirectEdit 单一表示**：`DirectEdit` 子类是存储事实；`Feature.rowKind=directEdit` 是
   可查询判别；写入时两者必须一致，读取时不一致 fail-closed。
7. **reference runtime**：`feature-executor.ts` 的 2 类/3 态是 reference-only（D-06 A）；
   adapter 映射 `direct-edit -> directEdit`、扩展状态，不得作为第二权威。
8. **未知值**：任何不在 9 类内的 `historyRowKind` 或不在 3 值内的 `Feature.rowKind`
   一律 `history/invalid-row-kind`，不得猜测。

### 3.4 迁移与回滚

1. BIS additive 增加 `historyRowKind` 与 `rowId`（Feature/DirectEdit/Sketch），
   `VariableRow` 已有 `rowId`；私有 schema ADR 决定属性名/索引。
2. 旧文档：没有 `historyRowKind` 时按“元素类 + definition/output”一次性迁移或只读；
   无唯一映射则 `legacy-unresolved`，不得按 `Feature.rowKind` 猜 6 类。
3. 现有设计文档/夹具更新映射表；`feature-executor` 测试保持参考状态，不作为产品证据。
4. **回滚**：关闭新 `historyRowKind` 写开关；旧 reader 只读；已写行保留；不回退 `rowId`；
   不做 schema downgrade。

### 3.5 影响面

- shared：`history-contract.ts` 的 9 类不变；可能新增 adapter/type guard；freeze 若改代码则更新。
- BIS：Feature/DirectEdit/Sketch/VariableRow additive 属性；全局唯一性校验；私有 schema ADR。
- history executor：一个 `historyPosition` 命名空间；dirty closure/rollback 以全局序为准。
- UI/Agent：只消费 9 类；`import` 通过 origin/definition 显示，不新增第二套树。
- RPC：若 `HistoryRow` 上 RPC，`rowKind` 用 9 值；`import` 不作为独立值。

### 3.6 审批主体

- **Owner+ARB**（契约词汇 + BIS schema 映射；ARB 当前为 owner-acting）。
  **Owner 2026-12-06 已按推荐批准 F-03；ARB owner-acting 同 Owner。**
- 私有 schema ADR/ARB（属性名/索引/迁移）。
- **Legal：不需要**。

### 3.7 验收测试

| ID | 场景 | 期望 |
|---|---|---|
| HR-01 | 9 类 rowKind 往返 | `HistoryRow` 序列化/反序列化不变 |
| HR-02 | BIS `Feature.rowKind=import` | 投影为逻辑 `feature` + origin imported；不出现在 9 类外 |
| HR-03 | DirectEdit 子类 + `rowKind=directEdit` | 一致；只改一个则 fail-closed |
| HR-04 | Feature 与 VariableRow 同 `historyPosition` | 全局冲突，零写 |
| HR-05 | 两个 Feature 同 `rowId` | 冲突，零写 |
| HR-06 | VariableRow `variableKind` 与 `historyRowKind` 不一致 | 拒绝 |
| HR-07 | 多输出 feature（plane + solid） | 按持久 `historyRowKind` 分类，不按 output 猜 |
| HR-08 | 变量行 inputs/outputs 为空 | 合法；依赖按位置/名称；不得伪造 port |
| HR-09 | `feature-executor` 2 类 adapter | `direct-edit -> directEdit`；仅 reference，不成为第二历史 |
| HR-10 | 未知 rowKind | `history/invalid-row-kind` |

---

## 4. F-04 `OutputRef` 是否进入 `PersistentRef` 联合

### 4.1 事实

| 位置 | 当前形态 | 关键约束/缺口 |
|---|---|---|
| `identity.ts:270-284` | `PersistentRef` 14 个 ID-only kind：body/face/edge/vertex/plane/curve/surface/region/part/feature/sketch/sketchEntity/sketchVertex/mateConnector | 联合的既有不变量是“ID 是名字，不是位置”；`FeatureRef` 只有 `featureInstanceId`/`portId?`，**无 revision** |
| `identity.ts:326-341` | `PERSISTENT_REF_KINDS` 14 值 | `query.ts` 另有一套结构联合（见下），并非同一类型 |
| `query.ts:170-179` | `PersistentRef` 9 个结构 kind；`FeaturePersistentRef.outputRevision?` 为 `OutputRevisionId`（string） | 查询 AST 的 `literal.refs` 直接使用它（`query.ts:392-395`） |
| `adapters.ts:433-570` | query↔identity 转换；`query feature.outputRevision` 被**拒绝**，理由是 identity `FeatureRef` 没有 revision 槽（`adapters.ts:567-571`） | 当前无法无损转换“带 revision 的 query feature ref” |
| `history-contract.ts:237-245` | T1-B 定义独立 `OutputRef`（scope/featureId/portId/outputRevision/kind/bodySetId/instancePath） | **不在** `PersistentRef`；`outputRefToFeatureRef`/`outputRefFromFeatureRef` 是唯一桥（`:892-929`） |
| `history-contract.test.ts:104-140` | 断言 `isPersistentRef(outputRef) === false`，而投影出的 `FeatureRef` 为 true | T1-B 已按 companion 方向测试 |
| `mate.ts:989-996` | mate 另有 `OutputRef {kind:"output", outputKind, featureInstanceId, portId, outputRevision, bodySetId?}` | 无 `RefScope`、无 `instancePath`；与 T1-B `OutputRef` 字段名不同 |
| `metadata.ts:57` | `metadata.ts` 直接 import `mate.ts` 的 `OutputRef`/`OutputKind` | PMI/BOM/drawing 当前消费 mate 形态，不是 T1-B 形态 |
| `mate.ts:1007-1018` | mate 的 `MateConnectorRef` 含 `outputRef`、owner lineage、expectedOutputRevision | identity 的 `MateConnectorRef` 只是 ID-only；两者是不同层，不可按名合并 |
| `gs-protocol.ts:681-710`、`interop.ts:3084-3090` | GS/Interop 各自 `GsOutputRef`/`InteropOutputRef`（string revision） | wire DTO；当前不在 `PersistentRef` |
| `AG1-CONTRACT-HARDENING-2026-12-06.md` CH-Q1-01 | 提出 `PersistentRefV2` 联合**包含** `OutputRef`（以及 OccurrenceRef/BodySetRef 等） | 未批准；与 D-08 B（已选）冲突，必须修订 |
| `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` D-08 | 推荐 B（独立 canonical 类型 + 显式 `ReferenceTarget`）；§4.1/§4.4 记录 Owner 2026-12-06 选择 B | D-08 B 决定“不并入单一联合”；canonical 形状/迁移按 F-04 推荐（Owner 2026-12-06 批准）落地 |
| ADR-MAP-03 §2.2/§2.3、ADR-MAP-08 §2.8 | `OutputRef` 是逻辑输出/端口/revision；`outputRevision` 与身份分离 | 支持“输出引用是 companion，不是实体身份” |

**结论性事实**：当前共有至少 4 种 output-ref 形态（T1-B、mate、GS、Interop），
加上 query 的 `FeaturePersistentRef.outputRevision` pin 和 identity 的无 revision
`FeatureRef`。D-08 B 已否决“把 OutputRef 塞进 `PersistentRef`”，但没有自动统一这些形态。

### 4.2 选项

| 方案 | 内容 | 结论 |
|---|---|---|
| A. 扩展 `PersistentRef` 增加 `output` 变体（CH-Q1-01） | 一个联合承载实体 + 输出 + revision | 与 D-08 B 冲突；revision pin 混入 ID-only 联合；需改 14-kind 及所有 consumer；不推荐 |
| B. 保持联合不变 + canonical `OutputRef` companion + `ReferenceTarget` + FeatureRef bridge | T1-B 方向；D-08 B | **推荐（与 D-08 B 一致）** |
| C. 给 `FeatureRef` 增加 revision 字段 | 用 query 的 `FeaturePersistentRef.outputRevision?` 形态 | 让 identity 联合再次承载 revision；且丢 `kind`/`instancePath`；不推荐 |

### 4.3 推荐（Owner 2026-12-06 批准的实施包，D-08 B 已定方向）

**推荐 B。** D-08 B 已决定不把 `OutputRef` 放入 `PersistentRef`；F-04 实施格式包已由
Owner 2026-12-06 按推荐批准（§6.2）；字段命名/迁移批次按本推荐落地，仍需实现门与
版本 bump：

1. **联合不变**：`identity.PersistentRef` 保持 14 kind；`query.PersistentRef` 保持其结构
   联合（或后续收敛到 identity，但不新增 output kind）。
2. **canonical `OutputRef`**：只保留一个富输出类型，建议放在独立模块（或
   `history-contract.ts` 继续承载），形状为：
   ```ts
   interface OutputRef {
     scope: RefScope;
     featureId: FeatureInstanceId;
     portId: string;
     outputRevision: OutputRevision; // 见 F-01
     kind: BodyKind;
     bodySetId?: BodySetId;
     instancePath?: FeatureInstancePath; // 见 F-05
   }
   ```
   `outputRevision`/`kind` 是 production facts，不是 feature identity。
3. **显式包装**：需要同时接受实体和输出的 API 使用
   `type ReferenceTarget = PersistentRef | OutputRef`；不得把 `OutputRef` 强转为
   `PersistentRef`，也不得把 `FeatureRef` 当完整输出。
4. **唯一桥**：`outputRefToFeatureRef`/`outputRefFromFeatureRef` 是身份投影的唯一入口；
   `FeatureRef` 是 identity-only，不得持久化一份并行的 `OutputRef`；同一语义字段只能存一种。
5. **consumer 规则**：
   - `query.literal.refs`：继续只收 `PersistentRef`；带 revision 的 output 需求通过
     canonical `OutputRef` 单独解析，或新增显式 query 包装，不塞进 `literal`。
   - `adapters.ts`：把“拒绝 `query feature.outputRevision`”改为**显式投影**到 canonical
     `OutputRef`；无法投影时结构化错误，不能静默丢弃 revision。
   - `naming-service`：只解析 ID/实体；`OutputRef` 的 revision 解析属于 MS 输出 revision
     store，不进入命名服务。
   - `metadata.ts`（PMI/BOM/drawing）：从 mate `OutputRef` 迁移到 canonical `OutputRef`；
     旧 mate 形态用 `LegacyMateOutputRefV1` 适配。
   - `mate.ts`：`MateConnectorRef.outputRef` 逐步使用 canonical `OutputRef`；旧形态只读。
   - GS/Interop：`GsOutputRef`/`InteropOutputRef` 是 wire DTO，在边界转为 canonical；
     不持久化 wire DTO。
6. **禁止双表示**：同一 feature/port 输出不得同时以 `FeatureRef` 和 `OutputRef` 作为两条
   独立持久引用；`FeatureRef` 只作身份投影/查询锚点。
7. **修订 CH-Q1-01**：该备忘录的 `PersistentRefV2` 草案含 `OutputRef`，与 D-08 B 冲突；
   后续应把 `OutputRef` 从该联合移出，改为 `ReferenceTarget` 包装。否则 Phase B 会冻结
   一个与 Owner 决策不一致的联合。

### 4.4 迁移与回滚

| 阶段 | 内容 | 回滚 |
|---|---|---|
| P0（本文） | 只记录格式包；T1-B/freeze 不变 | 无 |
| P1 | 新增 canonical `OutputRef` 适配器；mate/metadata 旧形态只读；新写 canonical | 关闭新写开关，旧 adapter 保留 |
| P2 | query `FeaturePersistentRef.outputRevision` 显式投影到 canonical；adapters 不再静默拒绝/丢弃 | 恢复旧 query DTO 只读；不删类型 |
| P3 | GS/Interop wire adapter 统一；BIS `OutputRef` JSON 使用 canonical 字段 | 回退 wire adapter；wire DTO 不落库 |

- 不批量改写旧文档；旧 ref 只读或显式迁移；迁移失败零写。
- 契约版本：canonical `OutputRef` 若改变既有 export 形状，需 bump 相关契约版本并同 PR
  更新 `modeling-contract-freeze.json`；`PersistentRef` 14-kind 不变。
- **回滚不得**把 `OutputRef` 塞回 `PersistentRef` 以“兼容”；也不得删除旧 reader。

### 4.5 影响面

- identity/query/adapters/naming-service/metadata/mate/assembly/interop/gs-protocol；
- FeatureOp/直改/PMI/BOM/drawing/assembly 的输出引用；
- 冻结矩阵、modeling freeze、contract bundle、双端发布；
- BIS `OutputRef` JSON 与 `OutputRevision` 行；
- 不影响 `PersistentRef` 现有 14 kind 的运行时校验（新增属 companion，不改联合）。

### 4.6 审批主体

- **D-08 B 已由 Owner 记录（`CANONICAL-CONFLICT-DECISIONS` §4.1/§4.4，2026-12-06）**：
  联合成员问题已决。
- **本文件的 canonical 字段/迁移实施包已由 Owner 2026-12-06 按推荐批准**（P0-07；
  ARB owner-acting 同 Owner）；落地仍需实现门与版本 bump。
- **Legal：不需要**。

### 4.7 验收测试

| ID | 场景 | 期望 |
|---|---|---|
| PR-01 | `PersistentRef` 14 kind 快照 | 不新增 output/historyRow/instancePath |
| PR-02 | `OutputRef` round-trip | scope/featureId/portId/revision/kind/bodySetId/instancePath 完整 |
| PR-03 | `outputRefToFeatureRef`/`outputRefFromFeatureRef` | 身份一致；revision/kind 不改变身份 |
| PR-04 | query `literal.refs` 注入 `OutputRef` | 拒绝，提示使用 `ReferenceTarget`/先解析 |
| PR-05 | query `FeaturePersistentRef.outputRevision` 转换 | 投影为 canonical `OutputRef`；不静默丢弃 |
| PR-06 | mate 旧 `OutputRef` 读取 | 适配为 canonical；新写只写 canonical |
| PR-07 | metadata PMI/BOM/drawing | 使用 canonical；无 scope 的旧形态拒绝 |
| PR-08 | GS/Interop wire outputRef | 边界转换；不持久化 wire 字段名 |
| PR-09 | 双表示检测 | 同一输出同时存 FeatureRef+OutputRef 被拒绝 |
| PR-10 | CH-Q1-01 对照 | `PersistentRefV2` 不再含 OutputRef，改用 `ReferenceTarget` |

---

## 5. F-05 `FeatureInstancePath` 收敛与 `rollback-clipped` 命名

### 5.1 事实

| 位置 | 当前形态 | 关键约束/缺口 |
|---|---|---|
| `history-contract.ts:202-224` | `FeatureInstancePath { segments: FeatureInstancePathSegment[] }`；segment 含 `featureInstanceId`、`origin`（pattern/mirror/derived）、`originFeatureInstanceId?`、`originGeometryOpId?`、`metadata`（instanceIndex/instanceName/skipped/creationOrdinal） | T1-B canonical；identity key 只取 `featureInstanceId`（`:684-694`） |
| `AG1-IMPL-DESIGN-NAMING-PARAMS-2026-12-06.md:459-467`、`:944-952` | `FeatureInstancePath { steps: FeatureInstancePathStep[] }`；step 只有 `featureInstanceId` + `instanceIndex?` | 未批准设计；字段名 `steps` 与 T1-B `segments` 冲突；缺少 origin/metadata |
| `metadata.ts:1158-1177`、`:1164-1178` | `PatternInstanceTarget.featurePath: readonly FeatureInstanceId[]`；`PatternPropertyOverride.featurePath`；`PatternPropertyRow.featurePath` | 扁平 ID 数组；不是 canonical path 类型 |
| `metadata.ts:1189-1219` | `validateFeatureInstancePath` 只校验非空数组 + 每个 ID 是 `FeatureRef` | 不去重、不校验 origin、不产生 canonical path |
| `metadata.ts:1221-1223` | `featurePathKey = stableDigest(path)` | 与 T1-B `featureInstancePathIdentityKey`（stableStringify of IDs）不同的 key 算法，存在两套比较键 |
| `metadata.test.ts:436-538` | 使用扁平 `featurePath` 字符串数组 | 现有测试/契约按扁平数组 |
| ADR-MAP-03 §2.2/§2.7、ADR-MAP-08 §2.5、ADR-MAP-14 §107 | 要求 `FeatureInstancePath` 持久、instanceIndex 非身份 | 支持 T1-B 富路径方向 |
| `history-contract.ts:102-108`、ADR-MAP-08 `:63/85/89/98`、`feature-executor.ts:291/816-824` | 状态字符串 `rollback-clipped`（kebab-case） | 已批准 ADR 与现有 shared 参考实现使用 kebab-case |
| `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md:292-293`、`:968-969` | `rowStatus`/`outputValidity` 用 `rollbackClipped`（camelCase） | 与 ADR-MAP-08/T1-B/feature-executor 冲突 |
| `feature-executor.ts:267` | `HistoryRowKind = "feature" \| "direct-edit"` | 与 T1-B `directEdit` 命名不一致（相邻问题） |

**结论性事实**：路径有 3 种形态（T1-B `segments` 富路径、AG1 设计 `steps` 简化路径、
metadata 扁平 `featurePath`），并有 2 套比较 key；状态有 kebab/camel 两种拼写。
若不在 Phase B 前收敛，会出现“同一实例路径两种序列化、同一 rollback 状态两种字符串”。

### 5.2 选项

| 方案 | 内容 | 优点 | 缺点 |
|---|---|---|---|
| A. T1-B 富路径为 canonical；metadata 扁平数组为 identity projection | `segments` 唯一富类型；提供 `featurePathFromInstancePath` / `instancePathFromFeaturePath`；metadata 保留 `featurePath` 字段但声明为投影，或 additive 增加 `instancePath` | 保留现有 metadata 兼容；满足 ADR-MAP-03/08/14；一个 identity key | 需要 adapter；metadata 旧字段与新字段并存需一致性校验 |
| B. 把 metadata 全部改成 canonical `FeatureInstancePath` | 删除扁平数组 | 类型统一 | 破坏现有 metadata 契约/测试；需要版本化迁移；对仅需 ID 列表的调用方过重 |
| C. 把 canonical path 简化为扁平 ID 数组（对齐 metadata） | 丢弃 origin/metadata | 最小 | 违反 ADR-MAP-03/08 的 instance lineage/元数据要求；pattern/mirror 语义丢失 |

### 5.3 推荐（Owner 2026-12-06 批准）

**推荐 A：T1-B `FeatureInstancePath`（`segments`）为唯一 canonical 富路径；
`metadata.featurePath` 保持为 identity projection；两者用同一个 identity key 函数；
新增/迁移字段不得形成第二套路径事实。`rollback-clipped` 的 canonical 拼写为 kebab-case。**

#### 5.3.1 路径收敛规则

1. **canonical 类型**：`FeatureInstancePath { segments }`；`segments` 胜出，AG1 设计的
   `steps` 在后续修订中改为 `segments`，不改 T1-B。
2. **metadata 投影**：`featurePath: readonly FeatureInstanceId[]` 定义为
   `featureInstancePathIdentityIds(path)` 的投影；提供：
   ```ts
   function featurePathFromInstancePath(path: FeatureInstancePath): readonly FeatureInstanceId[];
   function instancePathFromFeaturePath(ids: readonly FeatureInstanceId[], origin: FeatureInstanceOrigin): FeatureInstancePath;
   ```
   `origin` 必须显式提供（pattern-property 上下文用 `pattern`）；不得静默默认。
3. **同一 key**：metadata 的 `featurePathKey` 与 T1-B 的
   `featureInstancePathIdentityKey` 必须收敛到同一 canonical identity key；当前
   `stableDigest(array)` 与 `stableStringify(ids)` 不得并存。
4. **一致性**：若 metadata 记录同时携带 `featurePath` 与 `instancePath`，校验
   `featurePath === featurePathFromInstancePath(instancePath)`；不一致 fail-closed。
   同一记录不得把两者作为独立事实分别修改。
5. **校验**：metadata adapter 必须执行 canonical path 规则（非空、ID 不重复、origin 合法）；
   现有 `validateFeatureInstancePath` 只做非空/opaque 检查，不足。
6. **持久化**：新写优先 `instancePath`；`featurePath` 仅作兼容/索引投影；旧文档只读或
   显式迁移；不批量改写。

#### 5.3.2 `rollback-clipped` 命名规则

1. **canonical wire/逻辑值**：`rollback-clipped`（kebab-case），与 T1-B、
   `feature-executor.ts`、ADR-MAP-08 一致。
2. **BIS 设计**：`Feature.rowStatus`/`FeaturePort.outputValidity` 的字符串值改为
   `rollback-clipped`；若 EC enum 成员名必须是 CamelCase，则 enum 成员名只作 schema
   语法，wire/存储字符串仍映射为 `rollback-clipped`，不得暴露两种值。
3. **显示优先级**：`rollback-clipped > suppressed > faulted > pending > active` 不变。
4. **相邻命名**：`directEdit` 是 T1-B 逻辑值；`feature-executor.ts` 的 `direct-edit` 是
   reference adapter 值，映射为 `directEdit`，不进入 canonical wire。
5. **搜索/断言**：禁止 `rollbackClipped` 出现在 shared 契约、BIS 设计契约值、API 响应或
   fixture 的 canonical 字段中；仅允许出现在说明其被映射的文档/代码注释里。

### 5.4 迁移与回滚

1. 在 metadata 增加 adapter/helper；现有扁平 `featurePath` 仍可读；新写可选 canonical
   `instancePath`。
2. 统一 key 函数后，旧 `stableDigest` key 只作读兼容；缓存重建；不批量改写记录。
3. AG1 设计文档把 `steps` 改为 `segments`；BIS 设计把 `rollbackClipped` 改为
   `rollback-clipped`；这些是未批准设计的修订，不是代码变更。
4. **回滚**：保留旧 `featurePath` reader 和旧 key；关闭新 `instancePath` 写；已写记录
   保留；不删除字段；不做 schema downgrade。

### 5.5 影响面

- shared `metadata.ts`/`history-contract.ts`；freeze hash（若代码变更）。
- ADR-MAP-03/08/14 的实现说明；AG1 设计文档；BIS schema 设计。
- pattern/mirror/Derived 的属性覆盖、PMI/BOM/装配实例寻址。
- 无 RPC 字段直接变化；若 metadata DTO 上 RPC，additive。

### 5.6 审批主体

- **Owner+ARB**（路径契约/命名；ARB 当前 owner-acting）。
  **Owner 2026-12-06 已按推荐批准 F-05；ARB owner-acting 同 Owner。**
- 私有 schema ADR（`rowStatus` 字符串/enum 映射）。
- **Legal：不需要**。

### 5.7 验收测试

| ID | 场景 | 期望 |
|---|---|---|
| IP-01 | T1-B `segments` round-trip | origin/metadata/ID 完整 |
| IP-02 | metadata 扁平 `featurePath` ↔ canonical path | 投影/反投影一致；origin 显式 |
| IP-03 | 同一 path 两种 key | `featurePathKey` 与 `featureInstancePathIdentityKey` 相同 |
| IP-04 | 重复 FeatureInstanceId | 拒绝 |
| IP-05 | metadata 同时有 `featurePath`/`instancePath` 但不一致 | fail-closed |
| IP-06 | reorder/count/skip | ID 不转移；metadata 可变 |
| IP-07 | AG1 `steps` 旧 fixture | 只读适配为 `segments`，不双写 |
| IP-08 | metadata 空数组/纯数字 ID | 拒绝 |
| RB-01 | T1-B/feature-executor/ADR-08 状态 | 均为 `rollback-clipped` |
| RB-02 | BIS `rollbackClipped` 旧值 | 读适配为 kebab；新写只写 kebab |
| RB-03 | 优先级 | `rollback-clipped` 最高，内层 fault/suppression 保留 |
| RB-04 | `direct-edit` reference 值 | 只映射为 `directEdit`，不进入 canonical wire |

---

## 6. 共同发布门与签字

### 6.1 共同门

| Gate | 条件 |
|---|---|
| G-FMT-01 决策签字 | Owner 对本文件 F-01..F-05 逐项选择（采纳/条件/拒绝/暂缓）并写日期；不得以协调方转述代替签字原文。**2026-12-06：Owner 按推荐全部采纳（§6.2）。** |
| G-FMT-02 设计修订 | AG1-BIS/AG1 设计文档按签字结果修订；与已批准 D-08 B/D-03/D-05/D-06 对齐 |
| G-FMT-03 代码/冻结 | 任何实现 PR 同批更新 `modeling-contract-freeze.json` 与 contract bundle；`check-modeling-freeze.mjs --update` 不在 CI 运行；禁止只改 manifest 掩盖 surface 变化 |
| G-FMT-04 迁移 | 旧 fixture/负例/dry-run/回滚齐备；无产品数据批量改写；0 silent retarget |
| G-FMT-05 证据 | 触碰 RPC/BIS/schema/tx 的实现需 StandaloneDb + 真栈证据；jsdom-only/harness 不算产品证据 |
| G-FMT-06 许可/Gate | 不改变 ACIS/TrueForm/GPL/STEP 许可 blocked；不宣称 G0/G1/Stage 1/G2/G3 关闭 |

### 6.2 签字表（Owner 2026-12-06 已签）

| 项 | Owner 选择（采纳/条件/拒绝/暂缓） | 日期 | ARB | Legal |
|---|---|---|---|---|
| F-01 `outputRevision` branded 正整数 + wire codec | **采纳（按推荐）** | 2026-12-06 | 会签（owner-acting，非独立） | 不需要 |
| F-02 `paramsDigest` 前缀 `sha256:<64hex>` | **采纳（按推荐）** | 2026-12-06 | 会签（owner-acting，非独立） | 不需要 |
| F-03 9 类逻辑 rowKind + BIS 存储映射 + 全局 rowId/historyPosition | **采纳（按推荐）** | 2026-12-06 | 会签（owner-acting，非独立） | 不需要 |
| F-04 canonical `OutputRef` companion + `ReferenceTarget`（D-08 B 实施包） | **采纳（按推荐）** | 2026-12-06 | 会签（owner-acting，非独立） | 不需要 |
| F-05 `segments` canonical + metadata 投影 + `rollback-clipped` | **采纳（按推荐）** | 2026-12-06 | 会签（owner-acting，非独立） | 不需要 |

> F-01..F-05 由 Owner chenjinxian 2026-12-06 按推荐批准；ARB 为 owner-acting，非独立意见。
> D-08 B 的方向已由 Owner 在登记文件中记录；本表 F-04 签字的是**实施格式包**，
> 不是重新表决联合成员。F-04 的 D-08 B 方向已在 `reference-target.ts` 实现，
> workspace/selection 契约也已在 `workspace.ts` 实现（T1-Y/T1-AB）；批准不等于
> 格式冻结/实现完成。F-01/F-02 落地需 paired version bump/release；F-03 的 BIS
> mapping 由 backend 实现；F-05 待实现。T1-AD 复核未发现 P0/P1，P2 债务见 §0.5。

---

## 7. 不宣称

- 不宣称 F-01..F-05 已冻结、已实现或已通过产品测试；Owner 2026-12-06 仅按推荐批准
  决策。F-04 的 D-08 B 方向实现（`reference-target.ts`）与 workspace/selection
  契约实现（`workspace.ts`）不等于格式冻结；F-01/F-02 落地需 paired version
  bump/release，F-03 的 BIS mapping 由 backend 实现，F-05 待实现。
- 不宣称 T1-B/shared 代码、`modeling-contract-freeze.json`、ADR 或 CLAUDE.md 已被本文修改。
- 不宣称 D-08 B/D-03/D-05/D-06 的登记签字本身构成 F-01..F-05 的批准；F-01..F-05
  由 Owner 2026-12-06 单独签字（§6.2）。
- 不宣称 `PersistentRefV2`、BIS schema、GS/Interop wire、query 契约已收敛。
- 不宣称任何 AT/真栈/StandaloneDb 已运行；不宣称 G0/G1/Stage 1/G2/G3 关闭。
- 不宣称 ACIS/TrueForm/GPL/STEP/healing 许可有变化；许可项保持 blocked。
