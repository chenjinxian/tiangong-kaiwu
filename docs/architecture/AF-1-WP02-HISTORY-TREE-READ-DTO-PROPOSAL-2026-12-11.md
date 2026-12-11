# AF-1 WP-02 — 历史树读取 DTO 契约提案（History Tree Read DTO）

> **状态：Proposed / Pending。本文件不是接口冻结、不是 RPC 实现、不是
> schema 变更、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-02 的首份
> 具体提案；所有名字/字段/版本均为**建议**，最终由 CCB/ARB 决定。
>
> 本文件已按
> `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md` 的
> AUD-01 / AUD-06 / AUD-07 / AUD-08 / AUD-11 / AUD-14 与
> `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md` 的
> R-04 / R-06 意见做**文档级修订**；
> 修订不等于批准、冻结或阻塞解除，相关判定仍归 CCB/ARB。逐条状态见 §10。
>
> 日期：2026-12-11
> 依据：
> - `FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`（FZ-02 Owner 方向已记录；
>   不是独立 ARB/CCB 签收，不是 AIRR/ADR 批准）
> - `AF-1-CONSISTENCY-AUDIT-2026-12-11.md`（首轮修订的审计输入）
> - `AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`（Round-1 复核输入；
>   R-04/R-06）
> - `AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md`（S2-01，Draft/Pending）
> - `AIRR-P1A-HISTORY-EDIT-2026-12-08.md`（S2-03，Draft/Pending）
> - `S2-01-HISTORY-SCHEMA-EVIDENCE-2026-12-09.md`
> - `luban-cad/packages/shared/src/modeling/history-contract.ts`
> - `luban-cad/packages/shared/src/modeling/history-schema.ts`
> - `luban-cad/packages/shared/src/modeling/history-ports.ts`
> - `luban-cad/packages/shared/src/modeling/index.ts`
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 目标与结论摘要

### 0.1 目标

为特征树/历史树提供一个 **additive、只读、带 typed rows/ports/状态** 的读面，
使 Web/诊断/Agent 能消费 S2 目标契约，同时：

- `getFeatureTree` / `FeatureTreeEntry` **保持逐字兼容**；
- 不导出 internal schema、不改 1.90.0、不做 BIS 持久化；
- 不引入第二棵树、第二套身份或第二套端口。

### 0.2 建议结论（未批准）

1. **新增一个只读 RPC**（工作名 `getHistoryTree`；最终名由 CCB 定），
   不改变 `getFeatureTree` 的返回形状；旧客户端继续用旧方法。
2. 返回 `HistoryTreeReadResultV1`：canonical S2 rows + **显式 deferred
   canonical rows** + legacy-only projection rows + **base 只读快照 pin**
   （与 WP-06 命令 base 同一 wire 形状/版本，但不是写权限/命令 token）+
   display-only metadata + diagnostics。
3. `HistoryTreeRowV1` / `HistoryPortV1` / `LegacyHistoryRowV1` 及其传递类型
   在 CCB 批准后**仅作为读面导出**；内部 parser/投影实现仍不导出。精确
   冻结导出集见 §6.1。注意：`history-contract.ts`（`HistoryRow`/`OutputRef`/
   `RowId`/错误码）**已经**由 `modeling/index.ts` 公开导出；未导出的是
   `history-schema.ts`/`history-ports.ts`/`history-edit.ts`/`history-state.ts`/
   `history-preview.ts`/`history-undo-group.ts` 等 S2 schema 模块。
4. `FeatureTreeEntry` → **`LegacyHistoryRowV1`**（不是 `HistoryTreeRowV1`）
   的映射仅在 `orderKey` 形成唯一全序时成立；歧义/缺失/重复 →
   `legacy-unresolved`，不静默猜。`FeatureTreeEntry.id` **从不是身份**；
   legacy owner 为 `featureInstanceId`，否则 v1.87+ `stableId`
   （`featureIdKind: "legacyStableId"`）；legacy `rowId` 是
   `legacy-feature:`/`legacy-stable:` 前缀的投影身份，**不是 canonical 行的
   `rowId`**；canonical/legacy 两种 `rowId` 不得互相转换。
5. 版本列车：**1.91**。若 DQ-01 按推荐签收，则 1.90 内容冻结后只减不增；
   **本提案不依赖 DQ-01 签收**，也不扩 1.90，所有新增字段/方法均按 1.91
   提案。兼容矩阵按 `isVersionCompatible` 重写，见 §3.3。
6. 本提案不实现 RPC/UI；AF-2 另立开工授权。

---

## 1. 现状（只读事实）

| 事实 | 位置 | 对提案的含义 |
|---|---|---|
| `getFeatureTree` 返回 `FeatureTreeEntry[]`；字段 `id/featureType/orderKey/suppressed/status/params/name?/stableId?/visible?/properties?/featureInstanceId?/refVersion?/paramsVersion?/paramsDigest?` | `LubanFeatureRpcInterface.ts` | 旧方法不能改返回形状；新读面必须 additive |
| `FeatureTreeEntry.id` 从不是身份；`stableId` 是 v1.87+ 稳定目标 id（1.0.3 显式 `LubanCAD.Feature.stableId`，旧 1.0.2 只读回退 BIS FederationGuid）；`featureInstanceId` 是 v1.88 canonical 身份，不是 `id`/`stableId` 的别名 | `LubanFeatureRpcInterface.ts`；`history-schema.ts` `resolveLegacyOwner` | legacy 投影 owner 优先 `featureInstanceId`，否则 `stableId`；`id`/数组下标/`orderKey` 从不是身份；`stableId` 不是纯 display |
| `HistoryRow` 有 `rowId/historyPosition/rowKind/status/featureInstanceId?/definition?/instancePath?/inputs/outputs/suppression/rollback/fault?/pending?`，9 类 row / 5 态 | `history-contract.ts` | canonical 事实行；`rowId` 是不透明文档作用域身份 |
| `HistoryTreeRowV1` = `{ row: S2HistoryRow; treeIndex: number; ports: HistoryPortV1[] }`；`S2HistoryRow` 仅允许 `feature/sketch/plane/variable` 四类 | `history-schema.ts` | 内部读投影；其余五类显式 deferred |
| `DEFERRED_HISTORY_ROW_KINDS` = `queryVariable/compositePart/derived/mateConnector/directEdit`；`parseHistoryTreeRowV1` 遇到 deferred kind 以 `history-schema/unsupported-row-kind` fail-closed | `history-schema.ts` | 读 DTO 必须有 deferred 的显式表示/诊断，不能静默丢弃或整树无说明失败 |
| `HistoryPortV1` = `{ featureId, featureIdKind, portId, revision, kind, cardinality, role }`；`featureIdKind` 可为 `featureInstanceId`/`legacyStableId`；`role` 为 `main`/`additional` | `history-schema.ts` | 端口读面；canonical 行只接受 `featureInstanceId` owner |
| `LegacyHistoryRowV1` = `rowId/historyPosition/treeIndex/rowKind/status/featureType/owner/ports/legacyMainSynthesized` | `history-schema.ts` | 旧 `FeatureTreeEntry` 的独立只读投影；不是 canonical row |
| legacy owner = `featureInstanceId`（否则 `stableId`，`featureIdKind: "legacyStableId"`）；legacy `rowId` = `legacy-feature:`/`legacy-stable:` + owner；全部 `rowKind:"feature"` 行**无条件**合成一个 legacy `main`，合成 revision=1 只是读时占位 | `history-schema.ts` | legacy entry 无法区分多输出；合成 revision 不是持久 revision，不得作为 current pin |
| legacy status 映射：`suppressed → suppressed`、`status !== 0 → faulted`、否则 `active`；不发明 pending/rollback-clipped | `history-schema.ts` `legacyStatusOf` | 读 DTO 必须引用该映射，不得另立状态语义 |
| `LegacyHistoryProjectionResultV1` 仅在 `orderKey` 唯一全序时成功；否则 `legacy-unresolved`（reason：`invalid-entry`/`invalid-order-key`/`duplicate-order-key`/`missing-feature-identity`/`duplicate-owner-id`/`unsupported-row-kind`/`invalid-tree-index`）或 `history/invalid-row` | `history-schema.ts` | 旧 `orderKey` 不允许猜；不批量改写旧数据 |
| `history-contract.ts` 已由 `modeling/index.ts`（第 839 行 `export * from "./history-contract.js";`）公开导出；`history-schema.ts`/`history-ports.ts`/`history-edit.ts`/`history-state.ts`/`history-preview.ts`/`history-undo-group.ts` **未导出**、不在 modeling freeze/bundle 中 | `modeling/index.ts`；`modeling-contract-freeze.json`；`docs/contracts/contract-bundle.json` | 区分“canonical contract 已导出”与“S2 schema 模块未导出”；WP-02 的冻结集必须精确列出 |
| `LubanFeatureRpcInterface.interfaceVersion = "1.90.0"`（工作树；CCB 未签字、未发布、未启用）；握手 = `isVersionCompatible(backend, frontend)`：同 major 且 backend minor ≥ frontend minor；1.89 backend 不能服务 1.90 web，1.90 backend 可服务 1.89 web；R2 应用层精确门未实现 | `LubanFeatureRpcInterface.ts`；`INTERFACE-FREEZE-MATRIX.md` 第 29 行 | “旧 backend + 新 web”是握手失败，不是“方法不存在可回退”；1.91 矩阵见 §3.3 |
| 内部版本常量：`HISTORY_TREE_SCHEMA_VERSION = 'map-history-tree-schema/1'`、`HISTORY_CONTRACT_VERSION = 'map-history-contract/1'`、`HISTORY_PREVIEW_BASE_SCHEMA_VERSION = 'map-history-preview-base/1'`（internal） | `history-schema.ts`/`history-contract.ts`/`history-preview.ts` | `history-tree-read/1` 是新 wire schema，与内部 schema/版本列车不同，见 §2.2 |
| 既有错误码：`history/duplicate-row-id`、`history/duplicate-position`、`history/invalid-row`（`HistoryContractErrorCode`）；`history-schema/duplicate-port-producer`、`history-schema/multiple-main-ports`、`history-schema/multi-output-requires-explicit-ports`、`history-schema/unsupported-row-kind`、`legacy-unresolved`（S2-01/S2-02） | `output-revision.ts`；`history-schema.ts`；`history-ports.ts` | 读面必须复用精确码；禁止近似重复码，见 §4.1 |
| S2-01/02/03/04 AIRR 仍 Draft/Pending；S2 schema 模块无 RPC/UI | AIRRs/evidence | 本提案不能宣称“已批准/已实现” |

---

## 2. 建议的读面形状（Proposed，未批准）

### 2.1 RPC 方法

**建议**：新增只读方法

```text
getHistoryTree(iModelKey: string, partStudioId?: string): Promise<HistoryTreeReadResultV1>
```

- 与 `getFeatureTree` 相同的 scope 参数语义；
- **不替换** `getFeatureTree`；旧客户端继续使用旧方法；
- 默认 off/shadow；产品启用需 CCB/证据；
- 读路径零 rebuild/零写；不分配 ID、不写 params/journal/undo/push；
- 名字/签名最终由 CCB 定；若 CCB 选择 `getFeatureTree` additive 包装，
  也必须保持旧返回值的逐字兼容（见 §5 备选方案）。

**default-off 语义**：方法已注册但能力关闭时，必须返回显式不可用
（建议稳定码 `history/read-disabled`），不得返回空树、不得伪造 canonical
rows；方法未注册/未实现时是 RPC 方法不存在/能力失败，客户端必须显式提示
并按 §3.3 处理，不得假装 typed rows。

### 2.2 返回类型（建议名）

```ts
interface HistoryTreeReadResultV1 {
  readonly schemaVersion: 'history-tree-read/1';
  /**
   * Read-only base snapshot pin computed by the server from the persisted
   * canonical state. Wire-identical to WP-06 `FeatureOpBaseHistoryV1`
   * (`map-history-preview-base/1`); it grants nothing — not a write base,
   * not a lease/authorization or command token, not a rebuild trigger.
   */
  readonly base: HistoryTreeReadBaseV1;
  /** Canonical S2-01 rows: feature/sketch/plane/variable only. */
  readonly rows: readonly HistoryTreeRowV1[];
  /**
   * Canonical rows whose rowKind is one of the five deferred kinds.
   * The full canonical HistoryRow is retained; no ports projection is claimed.
   */
  readonly deferredRows: readonly DeferredHistoryTreeRowV1[];
  /** Legacy-only projection rows; never promoted to canonical rows. */
  readonly legacyRows: readonly LegacyHistoryRowV1[];
  /**
   * Unified read/display order of all rowIds (rows + deferredRows + legacyRows).
   * Display-only; never the semantic execution order.
   */
  readonly order: readonly RowId[];
  /** Display-only metadata keyed by rowId; never identity/semantics. */
  readonly display: readonly HistoryTreeDisplayV1[];
  /**
   * Non-fatal read diagnostics; empty on clean success. Fatal failures use
   * RPC error/unavailable envelopes, not this success shape.
   */
  readonly diagnostics: readonly QueryDiagnostic[];
  /** Honest source classification of the input representation. */
  readonly source: 'canonical' | 'legacy' | 'mixed';
}

interface HistoryTreeReadBaseV1 {
  /**
   * Same wire shape/version as WP-06 `FeatureOpBaseHistoryV1` and the internal
   * S2-05 `HistoryPreviewBaseV1` (`'map-history-preview-base/1'`). The read
   * base is a snapshot pin, not a command/write token; see the rules below.
   */
  readonly schemaVersion: 'map-history-preview-base/1';
  /** Ordered-history revision; non-negative safe integer (S2-05 domain). */
  readonly revision: number;
  /** Journal sequence; non-negative safe integer (S2-05 domain). */
  readonly journalSeq: number;
  /**
   * `sha256:` + 64 lowercase hex over the canonical base rows in
   * `historyPosition` order (S2-05 `rowsHashOf` rule). Canonical rows only:
   * legacy projection rows never enter it; an empty canonical set hashes the
   * empty row array.
   */
  readonly rowsHash: string;
}

interface DeferredHistoryTreeRowV1 {
  /** Full canonical row (HistoryRow), not narrowed to S2HistoryRow. */
  readonly row: HistoryRow;
  /** Display-only order (0-based); derived from the merged read order. */
  readonly treeIndex: number;
  /** Why no S2-01 read projection is produced. */
  readonly reason: 'row-kind-deferred';
}

interface HistoryTreeDisplayV1 {
  readonly rowId: RowId;
  /** Display-only type/name/icon; never used for identity or execution. */
  readonly featureType?: string;
  readonly name?: string;
  readonly labelKey?: string;
  readonly iconKey?: string;
  readonly visible?: boolean;
  /**
   * Legacy read-only references. `stableId` is also the legacy owner fallback
   * when featureInstanceId is absent; it is still not a canonical identity.
   */
  readonly legacyId?: string;
  readonly stableId?: string;
}
```

> **版本关系（AUD-14）**：`schemaVersion: 'history-tree-read/1'` 是本提案新增的
> **wire read-result schema**，不是 `HISTORY_TREE_SCHEMA_VERSION`
> （`'map-history-tree-schema/1'`，内部 S2-01 schema slice 版本），也不是 RPC
> `interfaceVersion`。内部版本只在 `history-schema.ts` 形状不兼容变化时 bump；
> 读 DTO 版本只在读结果形状不兼容变化时 bump。两者不互相代理。若 CCB 要求
> 与内部命名风格一致，可在冻结前改名为 `map-history-tree-read/1`；不得双名
> 并存。`/1` 内是否允许 additive 可选字段由 CCB 决定；不兼容变化必须 bump。

> **说明**：`rows`、`deferredRows`、`legacyRows` 分开，是为了诚实区分 canonical
> 事实行、deferred canonical 行与 legacy 只读投影；不得把
> `LegacyHistoryRowV1` 冒充 `HistoryRow`，也不得把 deferred 行静默丢弃。
> `display` 只做 UI 投影，不参与身份/执行/端口解析；不得从 display 反推
> historyPosition/ports/params。`base` 是服务端计算的只读快照 pin，不触发
> rebuild；其形状/版本与 WP-06 `FeatureOpBaseHistoryV1` 及内部 S2-05
> `HistoryPreviewBaseV1` 相同（见下）。

**R-04：读 base 与 WP-06 命令 base 的统一规则（文档级处理，仍待 CCB 记录）**

1. **同一 wire 形状/同一 `schemaVersion`**：`HistoryTreeReadBaseV1` 与 WP-06
   `FeatureOpBaseHistoryV1` 都是 `{schemaVersion: 'map-history-preview-base/1',
   revision, journalSeq, rowsHash}`，字段名与字段域（non-negative safe
   integer；`^sha256:[0-9a-f]{64}$`）逐一相同；内部 S2-05
   `HistoryPreviewBaseV1` 是同一形状的内部定义。不存在“读 base 版本”与
   “写 base 版本”两个版本号。
2. **恒等投影，无隐式转换**：在 `/1` 内，读 base → 命令 base 只允许原样
   复制同名字段（恒等函数），不得重算/改写 `rowsHash`、不得把
   `revision`/`journalSeq` 重新解释为其他域（不是 `SketchRevision`、不是
   `changesetId`）、不得去掉 `schemaVersion` 降级为裸三元组。客户端若把
   读 base 填入 `FeatureOpCommandV1.baseHistory`，服务端仍按 WP-06 §2.2
   规则把它当作**候选**并对照当前 head 重新验证（冷 base fail-closed、
   stale 拒绝、`rowsHash` 由服务端从 canonical rows 复算）。
3. **显式转换仅用于版本分叉**：若将来任一方向 shape/版本分叉，必须新增
   `schemaVersion` 并定义显式转换（如 `toFeatureOpBaseHistoryV1(readBase)`）
   并登记进冻结集；不得在 `/1` 内做静默字段搬运或版本重解释，`/1` 内不
   允许两套并存形状。
4. **读 base 不是权限/命令 token**：它不携带 ACL、租约、`groupId`、
   `idempotencyKey`、actor 或任何授权语义；读 RPC 成功不表示可写，也不
   表示 base 仍然新鲜。写权限与 stale 判定完全归 WP-06 服务端受理流程。
5. **类型名/导出路径仍待 CCB**：CCB 需在冻结记录中二选一并只保留一种：
   (a) 直接导出/复用 internal `HistoryPreviewBaseV1`（与 WP-06 同批、删除
   镜像）；(b) 保留 `FeatureOpBaseHistoryV1` public 镜像，读面
   `HistoryTreeReadBaseV1` 与其同形（推荐，避免把预览内部类型直接变成
   跨仓事实源）。无论选哪种，wire 形状与 `schemaVersion` 只有一个。

### 2.3 Deferred canonical 行的显式表示

`HistoryTreeRowV1.row` 的类型是 `S2HistoryRow`（仅 feature/sketch/plane/
variable）。其余五类（`queryVariable/compositePart/derived/mateConnector/
directEdit`）在 S2-01 中是显式 deferred；`parseHistoryTreeRowV1` 会以
`history-schema/unsupported-row-kind` fail-closed。本提案读面规则：

- deferred canonical 行**不进入** `rows`，进入 `deferredRows`；
- `deferredRows[i].row` 保留完整 canonical `HistoryRow`（含 inputs/outputs/
  rollback/fault/pending 等语义），但**不声明 ports 投影**；
- 每个 deferred 行必须产生一条非致命诊断
  `history-schema/deferred-row-kind`（含 rowId/rowKind），并在 `order`/
  `display` 中出现；
- 含 deferred 行的文档**不得整树无说明失败**，也不得静默丢弃；若 CCB 选择
  另一种策略（例如整树 fail-closed + 稳定码），也必须保留可区分诊断；
- consumers 不得执行/渲染 deferred 行为 S2 typed rows。

### 2.4 为什么不一定把 legacy 行塞进 `rows`

`LegacyHistoryRowV1` 没有 `inputs/outputs/rollback/fault/pending`，也没有
canonical `definition`/`instancePath`；把它放进 `HistoryTreeRowV1[]` 会制造
“看似 canonical、实际缺语义”的假行。分开返回更符合 FZ-02“canonical 单一
事实 + legacy 兼容投影”的口径。最终形态由 CCB/ARB 决定。

### 2.5 ports 的生成与 role/cardinality 来源

`HistoryPortV1` 由 S2-01/S2-02 读投影生成，`ports` 与 `row.outputs[]` 1:1：

| 字段 | 来源 | 验证规则 |
|---|---|---|
| `featureId` | canonical `row.featureInstanceId` | canonical 行必须为 `FeatureInstanceId`；缺失/不等 fail-closed |
| `featureIdKind` | canonical 行固定 `'featureInstanceId'`；legacy 行可为 `'legacyStableId'` | 非法枚举 `history-schema/invalid-port`；canonical owner 缺失/不等 `history-schema/port-owner-mismatch` |
| `portId` | `row.outputs[i].portId` | 同一行唯一；S2-02 还要求稳定语法 |
| `revision` | `row.outputs[i].output.outputRevision` | 精确相等，`history-schema/port-revision-mismatch` |
| `kind` | `row.outputs[i].output.kind` | 精确相等，`history-schema/port-kind-mismatch` |
| `role` | **尚未统一**：候选为 S5-03 `FeatureDefinitionPortV1`（internal，含 role）、manifest `FeatureManifestOutputV1`（无 role）、`feature.ts FeatureOutputPort`（无 role）、持久 S2-02 port 行（显式 role） | 单输出行由 S2-01 强制 `main`；多输出行必须显式声明，缺失 fail-closed |
| `cardinality` | 同上；S2-01/S2-02 目前只有 schema 默认 `{min:1,max:1}` 或显式 spec | 不得由数组位置/`portId`/display 推断 |

**WP-03 必须裁决 role/cardinality 的唯一权威来源并冻结其导出面；WP-02 不
另立第二套。** 首切片规则：

- 单输出行：`role: 'main'`、`cardinality: {min:1,max:1}`（S2-01 规则）；
- 零输出行：`ports: []`；
- 多输出行：只有存在**显式** `HistoryMultiOutputPortSpecV1`（来自上述唯一
  权威源）时才生成 ports；缺失时 fail-closed
  `history-schema/multi-output-requires-explicit-ports`（S2-02 既有码），
  不得从 display/数组位置/manifest 默认值猜 role/cardinality。D-R5 未决前，
  多输出行可以暂不进入产品读启用范围，但读 DTO 不得伪造端口语义；
- legacy 行：所有 `rowKind:"feature"` 行无条件合成一个 legacy `main`
  （单输出假定），`revision` 固定 1（读时占位，不是持久 revision）、
  `kind: 'solid'`、`cardinality: {min:1,max:1}`、`role: 'main'`；
  `legacyMainSynthesized: true` 标记该合成。legacy entry 不携带 output
  数量，**无法区分单输出与多输出**；不得把合成 revision=1 当作 current pin。

---

## 3. Legacy 兼容规则

### 3.1 `FeatureTreeEntry` → `LegacyHistoryRowV1`（不是 `HistoryTreeRowV1`）

- 仅当 `orderKey` 形成**唯一全序**时映射到 `historyPosition`；
- 缺失/重复/无效 `orderKey`、缺 feature identity、重复 owner、unsupported
  rowKind、invalid treeIndex → `legacy-unresolved`（reason 见 §1），
  不静默猜测；非数组输入为 `history/invalid-row`；
- **身份**：`FeatureTreeEntry.id` 从不是身份；数组下标/`orderKey` 也不是
  身份。legacy owner 优先取 `featureInstanceId`；缺失时取 v1.87+
  `stableId`，并标注 `featureIdKind: "legacyStableId"`。两者都没有 →
  `legacy-unresolved` reason `missing-feature-identity`；
- **rowId**：legacy `rowId` 由 owner 派生，带 `legacy-feature:` 或
  `legacy-stable:` 前缀；它是 legacy 投影身份（以 `RowId` 品牌承载），
  **不是 canonical 行的 `rowId`**。canonical/legacy 两种 `rowId` 不得互相
  转换、不得作为同一身份比较、不得用 legacy `rowId` 反查 canonical 行；
- **status**：严格引用 S2-01 现状映射：`suppressed → suppressed`、
  `status !== 0 → faulted`、否则 `active`。不发明 pending/
  rollback-clipped，不另立状态语义；
- **ports**：所有 `rowKind:"feature"` 的行**无条件**合成一个 legacy `main`
  port（单输出假定）；sketch/plane/variable 行不合成 body port。合成
  `revision=1` 只是读时占位，不是持久 revision，不得作为当前 pin 或写回；
- 旧数据不批量改写；旧客户端继续读 `getFeatureTree`。

### 3.2 混合文档（mixed）合并/重编号/排除/冲突规则

v2 canonical 行与 legacy 行可能同时存在。建议规则（CCB 可改，但必须显式）：

1. **canonical 优先**：先按 `history-contract.ts` 的整树规则验证 canonical
   rows；重复 canonical `rowId` → `history/duplicate-row-id`；重复
   `historyPosition` → `history/duplicate-position`；端口单生产者冲突 →
   `history-schema/duplicate-port-producer`；多于一个 main →
   `history-schema/multiple-main-ports`。任一冲突 fail-closed。
2. **legacy 投影**：用 S2-01 `projectLegacyFeatureTree` 语义投影 legacy
   entries；`orderKey` 非唯一全序/缺身份/重复 owner 等 →
   `legacy-unresolved`（+ reason）或 `history/invalid-row`。不得在 mixed
   文档中跳过该失败只返回 canonical 行；那是静默丢弃。
3. **排除规则**：若 legacy owner 的 `featureIdKind === 'featureInstanceId'`
   且 `featureId` 等于某个 canonical row 的 `featureInstanceId`，该 legacy
   行不进入 `legacyRows`（canonical 行胜出），并产生非致命诊断
   `history-schema/legacy-row-superseded`（含 rowId/owner）。不得把
   `legacyStableId` 与 canonical 行做推测性匹配（canonical row 不携带
   `stableId`），也不得猜。
4. **rowId 冲突**：canonical `rowId` 与 legacy `rowId` 相等 →
   `history/duplicate-row-id` fail-closed（legacy 前缀使冲突罕见，但不得
   假设不可能）。
5. **重编号/排序**：`order` = canonical S2 rows（按 canonical
   `historyPosition` 升序）+ deferred canonical rows（按 canonical
   `historyPosition` 升序）+ legacy-only rows（按 legacy
   `historyPosition` 升序）。`treeIndex` 按该合并顺序重新计算为 0-based
   display 值；不改变 canonical `historyPosition`，也不改变
   `LegacyHistoryRowV1.historyPosition` 的 legacy 投影值。
6. **语义边界**：`order` 只是读/显示顺序；canonical 语义执行顺序只由
   canonical `historyPosition` 决定。legacy 行没有 canonical 执行位置，
   不可执行、不可作为输入生产者。
7. **source 分类**：`source` 描述输入表示，而不是过滤后的输出：
   - 输入只有 canonical rows → `'canonical'`；
   - 输入只有 legacy entries → `'legacy'`；
   - 两者都有 → `'mixed'`（即使所有 legacy 行都被排除）。
8. 旧数据不批量改写；不得让同一行同时以 canonical/legacy 两种形态出现。

### 3.3 旧客户端/新客户端与 1.91 兼容矩阵

握手语义以 `LubanFeatureRpcInterface` 现有注释和 iTwin
`RpcInterface.isVersionCompatible(backend, frontend)` 为准：同 major 且
backend minor ≥ frontend minor。因此：

| backend \ web | 1.90 web | 1.91 web |
|---|---|---|
| **1.90 backend** | 现状：旧方法/旧字段逐字兼容；无 `getHistoryTree` | **握手不兼容**（1.90 minor < 1.91 frontend）：客户端必须显式提示升级/继续使用 1.90 web；不得把“新方法不存在”当作可静默回退的场景，不得假装 typed rows |
| **1.91 backend** | **握手兼容**（backend minor ≥ frontend minor）：旧 `getFeatureTree` 返回形状/字段逐字兼容；新方法不被 1.90 web 调用；不得把新字段/新 DTO 下发给旧 web（R2 应用层精确门仍未实现） | 旧方法/旧字段逐字兼容；`getHistoryTree` 三态见下表 |

`getHistoryTree` 在 1.91 backend + 1.91 web 下的三态：

| 状态 | 行为 |
|---|---|
| **启用** | 返回 `HistoryTreeReadResultV1`；`base` 为只读快照 pin |
| **default-off** | 显式不可用（建议稳定码 `history/read-disabled`）；不得返回空树/假 canonical；客户端显示“未启用”并可只读回退 `getFeatureTree` |
| **不可用**（方法未注册/未实现） | RPC 方法不存在/能力失败；客户端必须显式提示，只能只读回退 `getFeatureTree`，不得猜 typed rows |

补充：

- 1.91 backend + 1.90 web 的兼容性来自握手规则，不来自“新方法不存在可
  回退”；因为旧 web 不会调用新方法，本提案保持 `getFeatureTree` 逐字
  不变，避免触发 R2 门缺失问题；
- 1.90 backend + 1.91 web 不是可回退场景，而是握手失败；客户端应提示
  升级 backend/降级 web；
- “1.90 只减不增”是 DQ-01 签收后的条件规则，不是当前已生效事实；本提案
  不依赖该签收，所有新增按 1.91 提案。

---

## 4. 错误/诊断与读路径

### 4.1 错误/诊断码：复用 vs 新增

**复用既有码（精确字符串，不得改名/重造）**：

| 场景 | 既有码/形状 | 定义处 |
|---|---|---|
| 重复 canonical rowId | `history/duplicate-row-id` | `output-revision.ts`（`HistoryContractErrorCode`） |
| 重复 canonical `historyPosition` | `history/duplicate-position` | `output-revision.ts` |
| canonical row 结构非法 | `history/invalid-row` | `output-revision.ts` |
| 端口单生产者冲突 | `history-schema/duplicate-port-producer` | `history-schema.ts`（S2-01） |
| 多于一个 main 端口 | `history-schema/multiple-main-ports` | `history-schema.ts`（S2-01） |
| 多输出缺少显式 port spec | `history-schema/multi-output-requires-explicit-ports` | `history-ports.ts`（S2-02） |
| deferred kind 在 S2-01 parser 中作为失败路径 | `history-schema/unsupported-row-kind` | `history-schema.ts`（S2-01） |
| legacy `orderKey` 非唯一全序/缺身份/重复 owner 等 | `legacy-unresolved` + `reason`（`invalid-entry`/`invalid-order-key`/`duplicate-order-key`/`missing-feature-identity`/`duplicate-owner-id`/`unsupported-row-kind`/`invalid-tree-index`） | `history-schema.ts`（S2-01） |
| legacy 投影输入非数组 | `history/invalid-row` | `history-schema.ts`（S2-01） |

**新增码（统一命名空间；CCB 未批前不得写入 wire 词表）**：

| 场景 | 建议新码 | 命名空间/性质 |
|---|---|---|
| 读结果 `schemaVersion` 不受支持 | `history-schema/unsupported-schema-version` | `history-schema/`；fatal |
| deferred canonical 行被显式表示（非失败） | `history-schema/deferred-row-kind` | `history-schema/`；**非致命诊断** |
| mixed 文档中 legacy 行被 canonical owner 取代（非失败） | `history-schema/legacy-row-superseded` | `history-schema/`；**非致命诊断** |
| `getHistoryTree` 能力 default-off | `history/read-disabled` | `history/`；能力不可用（不返回数据） |

**禁止**：

- 不再提议 `history/duplicate-row`（近似重复）——使用
  `history/duplicate-row-id`；
- 不再把 `history/duplicate-position` 标成“提案”——它已是既有码；
- 不再写裸 `history/duplicate-port-producer`——必须是
  `history-schema/duplicate-port-producer`；
- 不再写裸 `multiple-main-ports`——S2-01/S2-02 读面使用
  `history-schema/multiple-main-ports`；`feature-definition/multiple-main-ports`
  是 S5-03 的另一命名空间，本读面不使用；
- 不再提议 `history/schema-unsupported`——使用
  `history-schema/unsupported-schema-version`。

> 本表只是提案；不得在未获 CCB 前写进 wire 契约/词表。新增诊断码用于
> `HistoryTreeReadResultV1.diagnostics`，不是 S2-01 throwing parser 的错误码；
> 若 CCB 决定把它们并入 `HistorySchemaIssueCode`，须单独评审。
>
> **fatal vs 非致命**：fatal 读失败（例如 `schemaVersion` 不支持、canonical
> `rowId`/`historyPosition` 冲突、legacy 投影整体失败）**不得**返回部分
> `HistoryTreeReadResultV1`；应使用 RPC 错误/不可用信封 + fatal code（类型
> 见 §6.1 `HistoryTreeReadFatalCode`）。`HistoryTreeReadResultV1.diagnostics`
> 只承载非致命诊断（deferred 行、superseded legacy 行等）。
> `history/read-disabled` 是 RPC 能力拒绝码，不是读结果 schema 的 fatal 码，
> 也不在 `HistoryTreeReadFatalCode` 中。
>
> **`HistoryTreeReadFatalCode` 与既有错误族的关系（R-06）**：它是**组合
> 别名**，不新增任何码字符串：
> `HistoryTreeReadFatalCode = HistoryPortSchemaErrorCode | 'history-schema/unsupported-schema-version'`。
> 其中 `HistoryPortSchemaErrorCode = HistorySchemaErrorCode | HistoryPortSchemaIssueCode`，
> `HistorySchemaErrorCode = HistoryContractErrorCode | HistorySchemaIssueCode`：
>
> - `HistoryContractErrorCode`（`output-revision.ts`，经 `history-contract.ts`
>   公开）覆盖 `history/*`、`output/*`、`instance-path/*`；
> - `HistorySchemaIssueCode`（`history-schema.ts`）覆盖 S2-01 树/端口投影码
>   与 `legacy-unresolved`；
> - `HistoryPortSchemaIssueCode`（`history-ports.ts`）覆盖
>   `history-schema/multi-output-requires-explicit-ports`、
>   `history-schema/port-role-conflict`、`history-schema/invalid-port-id`、
>   `history-schema/port-order-mismatch`；
> - `history-schema/unsupported-schema-version` 是本提案唯一新增的 fatal 码
>   （读结果版本门）。
>
> 非致命诊断（`history-schema/deferred-row-kind`、
> `history-schema/legacy-row-superseded`）与 `history/read-disabled` 不在该
> union；读路径不构建 plan/intent，故 `history-preview/*`、`history-edit/*`、
> `history-state/*` 也不在该 union。fatal 码若将来由 CCB 并入
> `HistorySchemaIssueCode`/`HistoryPortSchemaIssueCode`，必须单独评审并 bump
> 对应 schema 版本。

### 4.2 读路径不变量

- 零设计写/几何写/cache 持久写/ID 分配/OpLog/undo/push；
- 不触发 rebuild/evaluator；只读已持久化/已投影状态；
- `base` 从已持久化 canonical 状态计算，只作为读快照 pin；不得由客户端
  触发 rebuild/写事务。它不是写权限/租约/命令 token；客户端可把它作为
  `FeatureOpCommandV1.baseHistory` 的候选值（同形同版本），但 WP-06
  服务端必须按当前 head 重新验证（冷 base fail-closed、stale 拒绝、
  `rowsHash` 复算），不得因来源是读 RPC 而跳过验证；
- 不读 last-healthy 冒充 current；
- 不做 ACL/租约变更；权限按既有读规则；
- 不返回私有路径/源码/native 证据/客户数据。

---

## 5. 备选方案与推荐

### 方案 A（推荐）：新增只读 RPC

- 新增 `getHistoryTree`（名字 TBD）；
- `getFeatureTree` 完全不变；
- 版本 1.91 additive（不依赖 DQ-01 签收，也不扩 1.90）；
- 旧/新客户端兼容矩阵清晰；
- 缺点是短期多一个方法/读面。

### 方案 B：`getFeatureTree` 返回对象包装

- 将 `getFeatureTree` 返回改为 `{ entries: FeatureTreeEntry[]; history: ... }`；
- 会破坏旧客户端/旧冻结契约，需大版本或双读；
- **不推荐**。

### 方案 C：只做 shared internal，不接 RPC

- 无法让 Web/诊断消费 typed rows；
- 只能作为 schema 证据，不能推进树架构；
- **不推荐作为 AF-1 终点**。

**推荐**：方案 A。它符合 ADR-MAP-16 的 additive 原则，且不改变现有
`getFeatureTree` 的冻结形状；最终命名/版本由 CCB 定。

---

## 6. 版本列车、冻结导出集与发布

### 6.1 冻结导出集与 freeze/bundle（提案，未批准）

本提案只改本文档；下表是**建议的**冻结/发布清单，不是已执行变更。

**当前导出事实（AUD-11/AUD-14）**：

- `luban-cad/packages/shared/src/modeling/history-contract.ts` 已由
  `modeling/index.ts`（第 839 行 `export * from "./history-contract.js";`）
  公开导出，并已列入
  `docs/architecture/modeling-contract-freeze.json` 的 `modules` 与
  `docs/contracts/contract-bundle.json` 的 modeling modules；
  `HistoryRow`/`OutputRef`/`RowId`/`HistoryContractErrorCode` 已是 public。
- `luban-cad/packages/shared/src/modeling/history-schema.ts`、
  `history-ports.ts`、`history-edit.ts`、`history-state.ts`、
  `history-preview.ts`、`history-undo-group.ts` **未导出**，不在
  modeling freeze/bundle 中；WP-02 只提议导出读面，不导出 S2-03/04/05/06
  的编辑/状态/预览/undo 模块。

**建议的读面导出集**：

| 模块（仓库相对路径） | 导出项 | 种类 | parser/builder | 版本/freeze/bundle |
|---|---|---|---|---|
| `luban-cad/packages/shared/src/modeling/history-tree-read.ts`（建议新增的读 DTO 模块） | `HistoryTreeReadResultV1`、`HistoryTreeReadBaseV1`（与 WP-06 `FeatureOpBaseHistoryV1` 同一 wire 形状/`schemaVersion`；可作别名，命名待 CCB）、`DeferredHistoryTreeRowV1`、`HistoryTreeDisplayV1`、`HistoryTreeReadFatalCode`（组合别名，见 §4.1） | type | 否 | `history-tree-read/1`；base 的 `schemaVersion` 固定 `'map-history-preview-base/1'`；加入 modeling 导出图 |
| 同上 | `HISTORY_TREE_READ_SCHEMA_VERSION` | const | 否 | 同上 |
| 同上 | `S2HistoryRowKind`、`DeferredHistoryRowKind`、`HistoryPortRole`、`HistoryPortFeatureIdKind`、`LegacyHistoryUnresolvedReason` | type（re-export） | 否 | 传递类型，必须随读面导出 |
| 同上 | `HistoryPortSchemaErrorCode`、`HistorySchemaErrorCode`、`HistorySchemaIssueCode`、`HistoryPortSchemaIssueCode` | type（re-export，type-only） | 否 | `HistoryTreeReadFatalCode` 的组合成员；`HistoryContractErrorCode` 已经 `history-contract.ts` 公开；若 CCB 选择把 `HistoryTreeReadFatalCode` 内联为字面量联合，本行删除且 wire 词表不变 |
| 同上 | `S2HistoryRow`、`HistoryTreeRowV1`、`HistoryPortV1`、`HistoryPortCardinalityV1`、`LegacyHistoryRowV1`、`LegacyHistoryFeatureOwner`、`LegacyFeatureTreeEntryLike` | type（re-export） | 否 | 传递类型，必须随读面导出 |
| 同上 | `S2_01_HISTORY_ROW_KINDS`、`DEFERRED_HISTORY_ROW_KINDS`、`HISTORY_PORT_ROLES`、`HISTORY_PORT_FEATURE_ID_KINDS` | const（re-export） | 否 | 读面枚举；是否导出由 CCB 最终定 |
| 同上 | `buildHistoryTreeReadResultV1`（结果式，返回 `{ ok, code, diagnostics, result? }`） | function | **是（builder）** | 纯函数；不导出内部实现 |
| 同上 | `validateHistoryTreeReadResultV1`（结果式） | function | **是（validator）** | 纯函数；不导出内部实现 |
| `luban-cad/packages/shared/src/modeling/history-schema.ts` | 仅上述被显式 re-export 的符号成为 public；`projectLegacyFeatureTree`、`synthesizeLegacyMainPort`、`mainPortFromSingleOutput`、`validateHistoryTreeV1`、`parseHistoryTreeV1`、`parseHistoryPortV1`、`parseHistoryTreeRowV1`、`historyPortProducerKey`、`historyRowKindSupport`、`assertS2HistoryRowKind`、`HISTORY_TREE_SCHEMA_VERSION`、`LEGACY_MAIN_PORT_ID`、`LEGACY_MAIN_OUTPUT_REVISION`、`SINGLE_PORT_CARDINALITY`、`MULTI_PORT_CARDINALITY` **不导出** | — | 否 | 内部实现；不进入 public 读面 |
| `luban-cad/packages/shared/src/modeling/index.ts` | 仅增加 `export type { ... }` / `export { ... } from "./history-tree-read.js"`；不得 `export *` 整个 `history-schema.ts` | — | 否 | shared 源码变更同批 |
| `docs/architecture/modeling-contract-freeze.json` | 增加 `history-tree-read.ts`（以及其相对 re-export 图中的 `history-schema.ts`/`history-ports.ts`，若 freeze 工具按图收录，且仅限 §6.1 列出的 type-only 符号）到 `modules`；更新 `sourceHash` | freeze 清单 | — | `modeling-contract/1` additive；是否 bump contractVersion 由 CCB 定 |
| `docs/contracts/contract-bundle.json` | 由 `scripts/generate-contract-bundle.mjs` 重新生成：加入 modeling modules/`moduleCount`/`sourceHash`，并在 RPC 方法落地时更新 RPC version/`sourceHash` | bundle | — | `contract-bundle/1`；不手改生成器输出 |
| `docs/architecture/contract-freeze.json` | `LubanFeatureRpcInterface.interfaceVersion` = **1.91.0**（建议）、`sourceHash` 更新 | RPC freeze | — | 仅在方法声明落地时；本提案不执行 |
| `docs/architecture/rpc-validator-freeze.json` | 本提案不新增 `src/rpc/v2-fields.ts` validator，因此无新增冻结项；读结果 parser 属 modeling 侧 | — | 否 | 不变 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | CCB 签收后更新 1.91 行与兼容矩阵 | 矩阵 | — | 本提案不执行 |

**版本/冻结说明**：

- RPC `interfaceVersion`：建议 **1.91.0**；
- 读 DTO wire schema：`history-tree-read/1`；
- 内部 S2-01 schema：`map-history-tree-schema/1`，除非 `history-schema.ts`
  形状不兼容变化才 bump，**不等于**读 DTO 版本；
- `history-contract.ts` 当前已导出，WP-02 不重复冻结它；只冻结新增读面；
- 选择直接导出 S2-01 读形状（`HistoryTreeRowV1`/`HistoryPortV1`/
  `LegacyHistoryRowV1` 及其传递类型），不另立 public mirror：避免第二套
  形状。若 CCB 要求重命名/mirror，必须在同一批完成一次迁移，不得长期
  双形状并存；
- 读 base 与 WP-06 `FeatureOpBaseHistoryV1` 采用**同一 wire 形状与同一
  `schemaVersion`（`'map-history-preview-base/1'`）**；`HistoryTreeReadBaseV1`
  只是本读面类型名（可作别名），详见 §2.2 R-04 规则。CCB 需在冻结记录中
  二选一并只保留一种：(a) 直接导出/复用 internal `HistoryPreviewBaseV1`
  （与 WP-06 同批登记、删除镜像）；(b) 保留 `FeatureOpBaseHistoryV1`
  public 镜像，读面与其同形（推荐）。不得出现两套形状/两个
  `schemaVersion`。
- `HistoryTreeReadFatalCode` 是**组合别名**，精确定义见 §4.1：
  `HistoryPortSchemaErrorCode` 与 `'history-schema/unsupported-schema-version'`
  的联合，不新增码字符串，不含非致命诊断与 `history/read-disabled`。冻结
  声明必须引用四个 constituent 类型（type-only re-export，
  `history-schema.ts`/`history-ports.ts` 随之进入 freeze 图）或内联同一组
  成员；不得 `export *`。

### 6.2 版本列车与发布

- **1.90.0 现状**：工作树；CCB 未签字、未发布、未启用；DQ-01（1.90.0
  扩大 scope 签收/内容冻结）仍待 CCB（`OWNER-DECISION-QUEUE-2026-12-10.md`；
  `INTERFACE-FREEZE-MATRIX.md` 第 29 行）。
- **若 DQ-01 按推荐签收**：1.90 内容冻结后只减不增；本提案的新增一律进
  1.91。
- **本提案不依赖 DQ-01 签收**：即使 1.90 未签收，也不向 1.90 增加方法/
  字段；所有新增按 1.91 提案。
- 新方法/字段一律 **1.91**；`interfaceVersion` bump 与 freeze/bundle/
  `INTERFACE-FREEZE-MATRIX.md` 同 PR；
- shared → backend → web 同批；旧/新客户端兼容矩阵见 §3.3；
- 本提案不发布、不启用、不改变默认；CCB 未签前不得写入导出面。

---

## 7. 待 CCB/ARB 决定的问题

1. 方法名：`getHistoryTree` vs `getFeatureHistoryTree` vs 其他；是否需要
   session/lease 参数；default-off 能力码用 `history/read-disabled` 还是
   其他既有能力码。
2. `rows`/`deferredRows`/`legacyRows` 最终形状；deferred 行是否进入
   `order`/`display`；mixed 文档的合并/重编号/排除规则（§3.2 只是建议）；
   legacy 投影整体失败时采用整树 fail-closed（本提案建议）还是
   canonical rows + 诊断的备选模式。
3. `base` 的类型名/导出路径（正文已把读 base 与 WP-06
   `FeatureOpBaseHistoryV1` 统一为同一 wire 形状/`schemaVersion`；仍待
   CCB）：单一共享类型名（如 `OrderedHistoryBaseV1`）还是保留
   `HistoryTreeReadBaseV1` 别名；是否直接导出 internal
   `HistoryPreviewBaseV1`；`rowsHash` 的 canonical 序列化确认按 S2-05
   `rowsHashOf`（本提案 §2.2/§6.1 建议）。
4. ports 的 role/cardinality 唯一来源（S5-03/manifest/`FeatureOutputPort`/
   持久 S2-02 行）与首切片多输出行策略；由 WP-03 统一并冻结。
5. 错误/诊断词表：§4.1 的“复用 vs 新增”表；新增码是否并入
   `HistorySchemaIssueCode`；`HistoryTreeReadFatalCode` 采用 type-only 组合
   别名还是内联字面量联合；是否增加跨模块码字符串一致性检查。
6. 冻结导出集：§6.1 的模块/类型/const/parser/builder 清单（含
   `HistoryTreeReadFatalCode` 的 constituent type re-exports 或字面量内联）；
   是否导出 `LegacyFeatureTreeEntryLike`/枚举常量；是否采用
   `history-tree-read.ts` 新模块路径；modeling contractVersion 是否 bump。
7. 兼容矩阵/版本列车：1.91 三态与 `history/read-disabled` 的 wire 表现；
   1.91 backend + 1.90 web 的 R2 应用层门是否必须在本切片补齐。
8. `display` 元数据字段与来源（`FeatureTreeEntry` name/featureType vs
   manifest descriptor）；是否允许 `labelKey`/`iconKey`。
9. S2-01/03/04 AIRR 的 Owner 批准状态（当前 Draft/Pending）。

---

## 8. 验收（AF-1 文档级，不是实现）

- 本提案经 CCB/ARB 评审并记录决定；
- 方法名/返回形状/版本/兼容矩阵/错误码写入契约提案；
- 冻结导出集与 freeze/bundle 更新计划明确（§6.1），但本提案不执行；
- S2-01/03/04 AIRR 获 Owner 批准（另立记录，不由本提案代批）；
- 仍无 RPC/UI 实现；AF-2 另立开工授权与真栈证据计划。

---

## 9. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 实现、不是 AIRR/ADR 批准、不是
  实现授权或证据。
- 不宣称 `getHistoryTree`/`HistoryTreeReadResultV1` 已存在/已批准/已实现。
- 不宣称 S2-01/03/04 已批准；不宣称 v2 树/端口 UI 可用。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称审计发现已解除、提案已批准或已冻结；AUD/R 处理状态见 §10，最终
  判定归 CCB/ARB。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**

---

## 10. 审计响应（2026-12-11）

本节逐条记录对 `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md`
（AUD-01..AUD-14）与
`docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`
（R-04/R-06）相关意见的**文档级处理状态**。本节不是批准、不是冻结、不是
阻塞解除；最终判定归 CCB/ARB。

| 审计项 | 严重度 | 处理状态 | 本文件对应修订 |
|---|---|---|---|
| **AUD-01** WP-02 legacy 投影误述 | blocking | **已按审计建议修订（文档级）**：legacy owner 改为 `featureInstanceId`，否则 `stableId`（`legacyStableId`）；legacy `rowId` 为 `legacy-feature:`/`legacy-stable:` 投影身份，不是 canonical 行 `rowId`；所有 `rowKind:"feature"` 行无条件合成 `main`（单输出假定），合成 revision=1 是读时占位、不是持久 revision；legacy entry 无法区分多输出；引用 S2-01 status 映射；§0.2 #4 映射目标改为 `LegacyHistoryRowV1`；明确 canonical/legacy rowId 不得互相转换 | §0.2 #4、§1、§2.5、§3.1 |
| **AUD-06** 读 DTO 不能表示 deferred、缺 base/port 来源/mixed 规则 | important | **已按审计建议修订（文档级）**：新增 `deferredRows`（完整 `HistoryRow` + `history-schema/deferred-row-kind` 诊断，不静默丢弃/不整树无说明失败）；新增 `base` 只读快照 pin（Round-1 R-04 后与 WP-06 命令 base 同形同版本，含 `schemaVersion`）；新增 ports 字段来源表并明确 role/cardinality 由 WP-03 统一；定义 mixed 合并/重编号/排除/冲突 fail-closed 规则 | §2.2、§2.3、§2.5、§3.2；Round-1 残留 R-04 见本表 R-04 行 |
| **AUD-07** 错误码误引/近似重复 | important | **已按审计建议修订（文档级）**：复用精确既有码 `history/duplicate-row-id`、`history/duplicate-position`、`history-schema/duplicate-port-producer`、`history-schema/multiple-main-ports`；新增码统一命名空间（`history-schema/unsupported-schema-version`、`history-schema/deferred-row-kind`、`history-schema/legacy-row-superseded`、`history/read-disabled`）；以“复用 vs 新增”两栏列示；删除 `history/duplicate-row`/裸 `history/duplicate-port-producer`/`history/schema-unsupported` 等写法 | §4.1 |
| **AUD-08** 1.91 握手矩阵错误/1.90 冻结措辞 | important | **已按审计建议修订（文档级）**：矩阵改为 1.91 backend + 1.90 web（旧方法逐字兼容、新方法不被调用）/ 1.91 + 1.91（default-off/不可用/启用三态）/ 1.90 backend + 1.91 web（握手不兼容、显式升级提示）；“1.90 只减不增”改为“若 DQ-01 按推荐签收则……；本提案不依赖该签收，新增按 1.91 提案” | §0.2 #5、§2.1、§3.3、§6.2 |
| **AUD-11** 冻结导出集未枚举 | important | **已按审计建议修订（文档级）**：§6.1 列出模块路径、type/const、parser/builder 是否导出、版本、freeze/bundle 条目；处理 `HistoryTreeRowV1`/`HistoryPortV1`/`LegacyHistoryRowV1` 的传递类型（`S2HistoryRow`/`S2HistoryRowKind`/`HistoryPortCardinalityV1`/`HistoryPortRole`/`HistoryPortFeatureIdKind`/`LegacyHistoryFeatureOwner`/`LegacyHistoryUnresolvedReason` 等）；明确 `history-contract.ts` 已导出，而 `history-schema.ts`/`history-ports.ts`/`history-edit.ts`/`history-state.ts`/`history-preview.ts`/`history-undo-group.ts` 未导出；选择直接导出读形状而非另立 mirror | §1、§6.1；Round-1 残留 R-06 见本表 R-06 行 |
| **AUD-14** 零散命名/事实表/版本措辞 | minor | **已按审计建议修订（文档级）**：修正“S2 模块不导出”的过宽表述（区分 `history-contract.ts` 已导出与 S2 schema 模块未导出）；说明 `history-tree-read/1` 是 wire read-result schema，与内部 `map-history-tree-schema/1` 是不同版本列车；统一提案中的命名事实（`HistoryTreeRowV1`/`HistoryPortV1`/`LegacyHistoryRowV1`/`HistoryTreeReadResultV1` 等） | §0.2 #3、§1、§2.2、§6.1 |
| **R-04**（Round-1，AUD-06 残留）读 base 与 WP-06 命令 base 不是同一 wire 类型 | important | **已按审计建议修订（文档级，未批准/未冻结）**：`HistoryTreeReadBaseV1` 增加 `schemaVersion: 'map-history-preview-base/1'`，与 WP-06 `FeatureOpBaseHistoryV1` 及内部 S2-05 `HistoryPreviewBaseV1` 同形同版本；`/1` 内读 base → 命令 base 为恒等投影（不得重算/改写/降级），仅未来版本分叉时才允许显式转换并登记冻结集；明确读 base 是只读快照 pin，不是写权限/租约/命令 token，作候选命令 base 时仍须服务端按 head 重验；`rowsHash` 明确只覆盖 canonical rows（legacy-only/空 canonical 集合可计算） | §0.2 #2、§2.2（含新增 R-04 规则块）、§4.2、§6.1、§7 #3 |
| **R-06**（Round-1，AUD-11 残留）`HistoryTreeReadFatalCode` 引用但未定义 | important | **已按审计建议修订（文档级，未批准/未冻结）**：定义 `HistoryTreeReadFatalCode` 为组合别名（`HistoryPortSchemaErrorCode` 与 `'history-schema/unsupported-schema-version'` 的联合），并说明与 `HistoryContractErrorCode`/`HistorySchemaErrorCode`/`HistorySchemaIssueCode`/`HistoryPortSchemaIssueCode` 的组成关系；明确非致命诊断与 `history/read-disabled` 不在该 union；§6.1 增列 constituent type-only re-export（或内联字面量联合）与 freeze/bundle 图更新，冻结集不再引用未定义名。WP-06 侧的 `FeatureOpClientActorHintV1` 缺项与 base mirror/内部导出二选一不在本文件范围，仍归 WP-06/CCB 处理 | §4.1、§6.1、§7 #5/#6 |

> 本文件只修改了本提案自身；未修改任何代码、测试、配置、freeze packet、
> decision record、其他 WP、contract-freeze/modeling-freeze/contract-bundle
> 或 `interfaceVersion`；未运行测试、构建、真栈或发布命令。上述“已修订”
> 仅表示文档文字已按审计意见调整，不表示对应审计项已由 CCB/ARB 关闭，也
> 不表示提案已批准或冻结。
>
> **Round-1 遗留（不属于本文件可关闭项）**：
>
> - R-04 的 wire 形状统一已在正文处理，但“单一共享类型名 vs 别名、是否
>   直接导出 internal `HistoryPreviewBaseV1`”仍需 CCB/ARB 记录；
> - R-06 的 WP-06 侧（`FeatureOpClientActorHintV1` 未列入 WP-06 §3.3、
>   `FeatureOpBaseHistoryV1` 镜像与内部导出二选一）不在本文件修改范围，
>   仍归 WP-06 与 CCB/ARB；本文件只处理 WP-02 侧的 fatal code 定义与冻结
>   集完整性。
