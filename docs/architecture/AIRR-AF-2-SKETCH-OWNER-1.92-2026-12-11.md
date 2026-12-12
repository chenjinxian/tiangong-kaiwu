# AIRR — AF-2 shared 1.92 Additive Sketch Owner / Ports / Input Edges（canonical sketch 行与 feature→sketch 输入边）

> **状态：Proposed / Owner-directed implementation（2026-12-11；default off /
> test-only）。本文件不是 AIRR/ADR 正式批准、不是接口冻结、不是 CCB/ARB
> 签字、不是证据、不是实现完成、不是产品启用、不是 Gate/Stage/release
> 变化。**
>
> Owner 2026-12-11 “全部批准，继续完成全部任务”指令已由
> [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)
> 解释并记录为：批准**已完成架构冻结后的剩余 typed-rows/一致性完成项**，
> 以 **default-off / test-only** 继续；其中第 1 项即本切片——
> **shared 1.92 additive sketch owner/ports/input 边**。本文件是该切片的
> AIRR 与 CCB 受理输入；**shared 1.92 代码未实现**，正式签署按流程另行
> 记录（单人项目例外见 `EXCEPTIONS.md` X-35/X-36；本文件不代签）。
>
> 本文件**不迁移/不回填、不产品启用、不改变 v1 默认、不改变
> `getHistoryTree`/`HISTORY_TREE_READ_MODE=off` 默认**；CCB 条目
> `CCB-20261211-003` 以 **Proposed / Owner-directed implementation**
> 受理，未签字前不是正式冻结。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
> 产品默认写路径。**
>
> 日期：2026-12-11
>
> 依据：
> - [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)（Owner 指令；default-off/test-only）
> - [`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)（D-TR-1..10；D-TR-2 明确 sketch owner 须另立 1.92 additive）
> - [`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)（D-BLITE-1..4；feature-only 首切片）
> - [`AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md)（1.0.6 feature-only canonical；mixed 语义）
> - [`AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`](./AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md)（端口/输出/revision 形状与适配器边界）
> - [`AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`](./AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md)（DB-02 历史树/DB-03 端口/DB-08 数据持久化）
> - [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)（1.91 `getHistoryTree` Signed/Approved）
> - 只读源码锚点（不是证据/冻结清单）：
>   `luban-cad/packages/shared/src/modeling/history-contract.ts`、
>   `history-schema.ts`、`history-ports.ts`、`history-tree-read.ts`、
>   `identity.ts`、`identity-v2.ts`、`sketch-ir.ts`、
>   `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`

---

## 1. 状态块

### 1.1 本文件是什么

- **AF-2 shared 1.92 additive sketch owner/ports/input 边的 AIRR（Proposed）**：
  为“canonical sketch 行如何拥有 owner、如何暴露 region/curve 等输出端口、
  feature 如何以 input 边消费 sketch 输出”给出 additive、default-off 的
  契约设计、决策点与验收前置。
- **CCB 受理的设计依据**：`CCB-20261211-003`（Proposed /
  Owner-directed implementation）引用本文件作为 contract surface、
  compatibility、evidence plan、rollback 的登记输入；**受理不等于批准**。
- **实现前置与边界**：任何 shared 1.92 实现必须 default off/test-only、
  不迁移/不回填、不产品启用；实现与证据按后续流程另行登记。
- **诚实边界记录**：记录“`SketchId` 只是 `StableId` 别名、不能在 wire 上
  仅凭字符串区分 owner 种类”“legacy 草图无 canonical 身份”“读时合成 owner
  禁止”“不把 region 伪装成 BodyKind”等红线。

### 1.2 本文件不是什么

- **不是批准/冻结**：不批准本文件的 D-SK-1..11，不冻结任何 shared 类型/
  RPC/导出面/schema 常量/错误码/`interfaceVersion`，不更新 freeze/bundle/
  `INTERFACE-FREEZE-MATRIX.md`。
- **不是实现**：本文件不含 shared 1.92 代码、parser、validator、私有映射、
  flag 或测试；未运行任何测试/构建/真栈/发布命令。
- **不是证据**：不包含测试计数、真栈结果、覆盖率或发布产物；B-lite 的
  历史证据只是类别级输入。
- **不是迁移/回填**：不授权任何旧文档回填、schema 迁移、stableId 映射或
  数据改写。
- **不是产品启用**：不改变 v1 默认、不改变 `getHistoryTree`/
  `HISTORY_TREE_READ_MODE=off` 默认、不接产品树/FeatureTree/store、
  无用户可见入口、不发布。
- **不是 CCB/ARB 签字**：`CCB-20261211-003` 为 Proposed；不虚构签字，
  不把 Owner 指令写成 CCB/ARB 签署记录。

### 1.3 固定快照（2026-12-11）

| 项 | 状态 |
|---|---|
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release** |
| W0 | reviewed=5、accepted=0 |
| 能力账本 | full=0 |
| 产品默认 | v1 仍是产品默认写路径；v2/typed rows 能力默认 off |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.91.0"`（工作树；CCB/ARB 2026-12-11 已签、未发布、未启用） |
| `getHistoryTree` | 1.91 声明；backend default-off；typed rows 仅 B-lite feature-only default-off；未产品可用 |
| 1.92 | **不存在、未实现、未冻结**；本文件只是 Proposed 提案 |
| B-lite | 1.0.6 私有 schema feature-only canonical；mixed = canonical feature + 显式 legacy sketch；未发布/未回填 |
| 发布 | 无 release；1.91/1.92 均未发布、未配对 |

### 1.4 状态词

| 词 | 本文件中的含义 | 不等同于 |
|---|---|---|
| **Proposed / Owner-directed implementation** | 设计提案 + Owner 指令允许 default-off/test-only 准备与实现 | AIRR 正式批准、CCB/ARB 签收、接口冻结 |
| **additive** | 新增 optional 字段/新 discriminated variant/新 schema 常量，旧数据可忽略或 fail-closed；旧文档无需重写 | 无风险、无需评审 |
| **default off / test-only** | 新能力由 flag 关闭；只在测试/隔离真栈使用 | 产品启用、已实现证据 |
| **exactly-one owner** | 每行至多一个 owner，且 sketch 行/有输出的行必须有且仅有一个 | 可读时合成或猜测 |
| **fail-closed** | 未知 owner/端口/ref、缺 pin、跨文档 scope 时显式不可用，不猜、不补、不降级 | 空树成功、部分树成功 |

---

## 2. 背景与问题

### 2.1 背景

1.91 工作树已承载只读 `getHistoryTree` 声明与 default-off 壳；B-lite 1.0.6
在私有仓以 **feature-only** 方式持久 canonical feature 行（含新 `cPlane`
行；既有行 0 分配/不回填），mixed 文档只返回 **canonical feature 行 +
显式 legacy sketch 行**。这覆盖了 feature/plane 新行的 canonical owner 与
顺序问题，但 **sketch 行的 canonical owner、sketch 输出端口、feature→sketch
输入边仍不可表达**：

- 现有 canonical 规则要求 **任何有 outputs 的行必须有 `featureInstanceId`**，
  且 `output.featureId` 必须等于该 owner；sketch 不是 feature instance，
  v2 `sketchId` 是 `SketchId`，不能冒充 `FeatureInstanceId`。
- `HistoryPortV1` 的 canonical 端口 owner 只能是 `featureInstanceId`；
  sketch 的 region/curve/wire/point 输出无法生成 canonical 端口。
- 消费 sketch 的 feature（extrude/revolve/boolean 的 `regionRefs`、loft 的
  `sectionRefs`、sweep 的 `profileRegionRefs`/`pathRefV2`、hole 的
  `positionRefsV2`）在 canonical 树里缺少可引用的 source row/port/Region
  映射。

AF-2 typed-rows AIRR 的 D-TR-2 已明确：sketch 覆盖必须另立 **shared 1.92
additive** 提案，不得在 1.91/`history-tree-read/1` 内静默扩 owner kind。
本文件即该提案；Owner 2026-12-11 指令把其范围限定为 default-off/
test-only。

### 2.2 目标

1. 定义 **canonical sketch owner**：v2 草图行以持久的 `sketchId`（`SketchId`）
   作为 canonical owner，与 `featureInstanceId` 并列但互不冒充。
2. 定义 **sketch 输出端口**：region/curve/wire/point 端口的 owner、kind、
   cardinality、revision 与 read 投影形状，使 sketch 行 outputs 与 ports 可
   1:1 表达。
3. 定义 **feature→sketch 输入边**：feature 行 input 边可引用 sketch 行 +
   sketch 端口 + Region/曲线/点身份与 pin，且与存储的 v2 参数
   （`regionRefs` 等）有一致的映射规则。
4. 定义 **exactly-one owner 校验**：sketch 行与有 outputs 的行恰一 owner；
   feature 行语义逐字不变；legacy/v1 草图仍走显式 legacy 行。
5. 保持 **default off、无迁移/回填、无产品启用**；为 CCB/ARB 提供可逐项
   决策的 D-SK-1..11 与测试/回滚计划。

### 2.3 验收标准（本切片与后续实现）

- **本文件（文档级）**：范围/非目标、审计事实、D-SK-1..11、复用矩阵、
  跨仓影响、兼容/回滚/许可、测试计划与不宣称完整；不修改任何代码/
  测试/配置/freeze/bundle。
- **后续 shared 实现（default off/test-only）**：additive 类型/严格
  validator 只在新 schema 版本下接受 sketch owner；旧类型/旧 validator
  语义不被静默改写；旧 fixture 逐字兼容；负例（缺 sketchId、重复
  sketchId、owner 混用、未知 kind/owner、跨文档 region ref）全部
  fail-closed；不接产品树、不改 RPC 默认、不改 `getFeatureTree`。
- **后续私有映射（default off，另立私有 ADR/记录）**：仅在 v2 草图已有
  持久 canonical identity 与持久输出时投影 sketch 行/端口/input 边；
  无回填；读零写；隔离真栈证据按 E2/E3 记录。

---

## 3. 范围与非目标

### 3.1 范围（shared 1.92 additive，default off）

| 面 | 内容 | 状态 |
|---|---|---|
| **canonical sketch owner** | `HistoryRow` 新增 optional `sketchId`（仅 `rowKind='sketch'`）；v2 草图行以 `SketchId` 为 canonical owner；与 `featureInstanceId` 恰一；feature 行禁止 `sketchId` | Proposed |
| **sketch 输出端口** | `SketchOutputRefV1`（read 投影：`scope`/`sketchId`/`portId`/`outputRevision`/`kind`）；端口类 region/curve/wire/point；owner kind、kind 词表、cardinality、role 规则；与 row outputs 1:1 | Proposed |
| **feature→sketch 输入边** | `HistoryRowInputRef` additive：`sourceRowId` 指向 sketch 行、`portId` 指向 sketch 端口、`sourceRegionRef`/`sourceCurveId`/`sourceVertexId` 指向 item 身份与 pin；存储 `RegionRefV2` 到 read edge 的映射规则 | Proposed |
| **exactly-one owner 校验** | sketch 行恰一 owner；任何有 outputs 的行恰一 owner；output/port owner 与行一致；sketchId 全树唯一；legacy 草图永不进 canonical rows | Proposed |
| **版本/兼容** | `interfaceVersion` 1.91.0→1.92.0 additive 列车；新 schema 常量；旧 `/1` 语义冻结；未知值 fail-closed；旧客户端不调用新面 | Proposed |
| **私有映射（另立私有记录）** | v2 `sketchId`/1.0.5 `SketchOutputRecord` 到 canonical sketch 行/端口/input 边的 default-off 映射；无回填；同 `EditTxn`；读零写 | 未授权开工；仅本文件给规则 |

### 3.2 非目标（本切片明确不做）

- **产品启用**：不改变任何 flag 默认、不接 `FeatureTree`/`store`/UI、
  不形成第二棵产品树、无用户可见入口。
- **回填/迁移**：不对旧文档回填 `sketchId`，不迁移 legacy 草图，不做
  stableId → `SketchId` 映射；旧文档保持 legacy-only 并 fail-closed。
- **v1 草图 canonical 化**：legacy/v1 草图不带 canonical sketch owner，
  仍走 `LegacyHistoryRowV1`/legacy 行；不把 `FeatureTreeEntry.id`/
  `stableId` 升格为 `SketchId`。
- **variable/多输出求值器**：不新增 variable canonical 行、不实现多输出
  求值器、不把多输出硬塞进现有单输出链；`HistoryRow` 多端口只做读投影。
- **读时合成 owner/顺序**：不在读取时合成 `sketchId`、不把 `orderKey`
  当 `historyPosition`、不重建顺序；`historyPosition` 语义不变。
- **第二棵树/执行器/undo**：不新增第二套历史树、执行权威或 undo 权威。
- **能力/发布**：不翻转能力账本、不发布、不配对发布、不改变
  Gate/Stage/W0。

---

## 4. 只读审计事实与源码锚点

> 以下为只读事实（公共仓可核对）；代码锚点是事实来源，不是证据、冻结
> 清单或实现声明。

### 4.1 owner / row / port 现状（必须如实保留）

- `HistoryRow.featureInstanceId` **可选**；`feature`/`directEdit`/
  `mateConnector`/`compositePart` 四类行**强制** `featureInstanceId`；
  `feature` 行还必须有 `definition`。
- **任何有 outputs 的行必须有 `featureInstanceId`**（
  `history/missing-feature-instance-id`）；每个
  `outputs[].output.featureId` 必须等于该行的 `featureInstanceId`
  （`history/output-owner-mismatch`）。
- `HistoryPortV1` / canonical 树端口 owner **只能是
  `featureInstanceId`**；`assertPortsMatchRow` 对
  `featureIdKind !== 'featureInstanceId'` 或
  `port.featureId !== row.featureInstanceId` 以
  `history-schema/port-owner-mismatch` fail-closed。`legacyStableId`
  只用于显式 legacy 投影，永不进入 canonical 行。
- **legacy 草图行不带 `featureInstanceId`/`stableId`**；v2 `sketchId` 是
  `SketchId`（`identity.ts` 的 `StableId` 别名），**不是
  `FeatureInstanceId`**。
- 审计所见可映射到 canonical 树端口的 **`SketchOutputRecord` 为 0**；
  BIS 中不存在 **`玄镜CAD.FeaturePort` 类**（没有独立端口 element）。
- `orderKey` **非唯一全序**（feature `orderKey` 无唯一约束；草图 `orderKey`
  是读时推导、可重复且受 undo/discard 影响）。B-lite 已用持久
  `historyPosition`；**本波不重定义顺序**。
- B-lite 1.0.6 **仅 feature-only canonical**；mixed = canonical feature +
  显式 legacy sketch（`legacyStableId`、ports=[] + 诊断）。

### 4.2 身份与品牌事实（决策关键）

- `identity.ts`：`StableId` 是唯一品牌；`BodyId`/`FeatureInstanceId`/
  `SketchId`/`RegionId`/`CurveId` 等**都是 `StableId` 的别名**——wire 上
  字符串格式相同（`identity-v2.ts` 的 `parseSketchId`/
  `parseFeatureInstanceId` 都是 `lbid_` + 32 位小写 hex）。
- 因此**不能仅凭 ID 字符串判断 owner 种类**；canonical wire 必须有显式
  discriminant（现有 `featureIdKind`/新 `ownerKind` 或字段名），否则
  `SketchId` 与 `FeatureInstanceId` 在类型/格式上不可区分。
- `RegionRefV2` 已存在：`{kind:'region', refVersion:2, scope, sketchId,
  regionId, signature?, sketchRevision?, designHash?, paramsVersion}`；
  Region 身份按 DB-04 为 `(scope, sketchId, regionId)` ID-first，
  `signature` 只是 ID 命中后的 matcher，`area` 仅诊断。

### 4.3 sketch 输出事实

- `sketch-ir.ts` 的 `SketchOutput`：`{scope, sketchId, sketchRevision,
  designHash, entities, vertices, curves, regions, wires, diagnostics,
  validity}`；`SketchOutputCurve` 有 `curveId: CurveId`/`entityId`/`role`/
  `vertexIds`/`closedSingle`；`SketchOutputRegion` 有 `regionId: RegionId`/
  `signature`/`loops`/`area`（诊断）；`SketchOutputVertex` 有
  `vertexId: SketchVertexId`/`entityId`/`role`/`position`。
- `SketchV2OutputReadReady`（1.90 C3 只读）返回 `sketchId`/
  `sketchRevision`/`designHash`/`outputRevision`（正整数，per-sketch 输出
  代次，advisory）与共享 `SketchOutput`；读路径零生成/零重建/零写。
- 特征参数中消费草图的既有形状（1.90 工作树）：
  `ExtrudeParams`/`RevolveParams`/`BooleanParams.regionRefs`、
  `LoftParams.sectionRefs`、`SweepParams.profileRegionRefs` +
  `pathRefV2`、`HoleParams.positionRefsV2`。这些是 1.92 input 边需要
  映射的**既有消费者**，不新增第二套引用 DTO。

### 4.4 版本/read schema 事实

- `HISTORY_CONTRACT_VERSION = 'map-history-contract/1'`；
  `HISTORY_TREE_SCHEMA_VERSION = 'map-history-tree-schema/1'`；
  `HISTORY_MULTI_OUTPUT_PORTS_SCHEMA_VERSION =
  'map-history-multi-output-ports/1'`；
  `HISTORY_TREE_READ_SCHEMA_VERSION = 'history-tree-read/1'`。
- `HistoryPortV1.kind` 复用 `BodyKind`（`solid/sheet/wire/curve/point/plane/
  mateConnector/composite`），**没有 `region`**；端口 id 有严格语法
  （非空、≤64、无空白/控制字符、非裸数字/`Object.prototype` 键）；单输出
  行必须恰一个 `main`，多输出允许零或一个 `main`（S2-02）。
- `LubanFeatureRpcInterface.interfaceVersion = "1.91.0"`（工作树）。

---

## 5. 选项与推荐

### 5.1 sketch 行 owner 形状

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | `HistoryRow` 新增 optional `sketchId`，仅 `rowKind='sketch'`；与 `featureInstanceId` 恰一 | additive；不污染 feature 身份；legacy 可显式区分 | 需要新 validator 版本与错误码词表 | **推荐本波** |
| B | 给草图经 Naming 分配 `FeatureInstanceId` 作为 owner | 复用现有 owner 字段 | 把草图伪装成 feature instance；与 D-BLITE-1（仅 feature/plane 分配）冲突；语义错误 | **拒绝** |
| C | 引入通用 `owner:{kind:'featureInstanceId'\|'sketchId', id}` 替换现有字段 | 统一 owner 模型 | 改动大、影响所有 row 消费者；本波非必要 | **后置**（未来 ARB 决定） |

### 5.2 sketch 输出 ref / 端口形状

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | 新增 `SketchOutputRefV1` 变体；1.92 row outputs 是 feature `OutputRef` 与 sketch ref 的 discriminated union；`ports` 同步 union；1:1 校验复用 | 单一 outputs/ports 数组；旧行逐字不变；owner/kind 显式 | 需要新 schema 版本；旧 parser 对新键 fail-closed | **推荐本波** |
| B | 直接改公共 `OutputRef`（`featureId` 变 union/加 `sketchId`） | 形状更少 | 改动公共 canonical runtime ref；影响 reference-target/适配器；风险大 | **拒绝本波**（另立 ADR 才可） |
| C | 只在 tree-row `ports` 表达，不改 `row.outputs` | 改动小 | 违反 ports↔outputs 1:1 的既有 canonical 规则；产生两套输出事实 | **拒绝** |

### 5.3 端口 kind / cardinality

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | 新 sketch 端口 kind 词表 `region/curve/wire/point`（read 投影专用）；cardinality `{min:0,max:null}`；默认零 `main`（全 `additional`） | 忠实表达草图输出；不把 region 伪装成 sheet/solid | 新词表/新 schema 版本；`main` 规则需 CCB 裁定 | **推荐本波** |
| B | 复用 `BodyKind`，region→`sheet`/`solid` 映射 | 不加词表 | 语义不诚实；region 不是 B-Rep 片体；跨层误用 | **拒绝** |
| C | 只做 `curves` 端口（无 region） | 最小 | 无法表达 `regionRefs`（首要消费者） | **拒绝** |

### 5.4 feature→sketch input 边

| 选项 | 行为 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A（推荐）** | `HistoryRowInputRef` additive：`sourceRegionRef`（regionId + 可选 signature/sketchRevision/designHash）、`sourceCurveId`、`sourceVertexId`；`sourceRowId`=sketch 行、`portId`=sketch 端口；持久 sketch 输出必须显式 pin revision | 复用现有 input 结构；item 身份显式；stored RegionRefV2 可无损映射 | 字段名/pin 必填/成员校验位置待 CCB/ARB | **推荐本波** |
| B | 在 input 边内嵌完整 `RegionRefV2`（含 fully-pinned scope） | 与 wire 同形 | 树内重复持久 scope；scope 跨文档校验复杂；易成为第二套 pin | **拒绝本波** |
| C | 不表达 input 边，按源码顺序隐式消费 | 无改动 | 违反“输入必须显式”；无法审计/失效传播 | **拒绝** |

---

## 6. 决策点 D-SK-1..11

> 每条给推荐、理由、待批准点。**推荐不是决定**；未获 CCB/ARB 批准前不得
> 实现 shared 1.92 代码（本文件只做提案）。

### 6.1 汇总表

| ID | 决策点 | 推荐 | 待批准 |
|---|---|---|---|
| **D-SK-1** | sketch 行 owner 形状 | `HistoryRow` 新增 optional `sketchId`（仅 `rowKind='sketch'`）；不铸造/冒用 `featureInstanceId`；feature 行与 legacy 行不变 | CCB/ARB（字段名、品牌、是否未来引入通用 owner 信封） |
| **D-SK-2** | sketch 输出 ref 形状 | 新增 `SketchOutputRefV1`；1.92 版本内 row outputs/ports 接受 feature/sketch discriminated union；公共 `OutputRef` 不改 | CCB/ARB（是否包装 `OutputRef`、union 判别字段） |
| **D-SK-3** | 端口 owner/kind/cardinality | sketch 端口 owner kind `'sketchId'`；端口类 `regions`/`curves`/`wires`/`points`；kind 新词表 `region/curve/wire/point`；cardinality `{0,null}`；默认零 `main` | CCB/ARB（kind 词表、main 规则、端口类最小集） |
| **D-SK-4** | feature→sketch input 边 | 复用 `HistoryRowInputRef`，additive `sourceRegionRef`/`sourceCurveId`/`sourceVertexId`；`sourceRowId`=sketch 行、`portId`=sketch 端口；持久输出必须 pin revision | CCB/ARB（字段名、pin 必填、item 成员校验位置） |
| **D-SK-5** | exactly-one owner 校验 | sketch 行恰一 owner（`sketchId`，禁 `featureInstanceId`）；有 outputs 的行恰一 owner；output/port owner 与行一致；sketchId 全树唯一；legacy 草图不进 canonical rows | CCB（新错误码词表） |
| **D-SK-6** | schemaVersion 1.92 | RPC 1.91.0→1.92.0 additive 列车；新 `map-history-sketch-owner/1` 常量；`/1` 语义不暗改；含 sketch 行时用 `history-tree-read/2` additive variant；`getFeatureTree` 不变 | CCB/ARB（版本名、V2 result 是否必需） |
| **D-SK-7** | 兼容/未知值 fail-closed | 旧 1.91 读新数据 unknown-key/invalid-owner/invalid-kind 稳定拒收；不静默丢弃/降级；新读旧数据不变；缺 sketchId 不合成；1.91 backend 不能服务 1.92 新面 | CCB |
| **D-SK-8** | 后端映射（v2 sketchId/Naming；v1 legacy） | 用已持久 v2 `sketchId`，不为草图新分配/不回填；输出取自 1.0.5 `SketchOutputRecord`/`SketchOutput`；port revision 用持久 sketch output revision（新 domain 类型）；v1 仍 legacy；同 `EditTxn`；读零写 | ARB/CCB + 私有 schema ADR（如需投影扩展） |
| **D-SK-9** | mixed 语义 | 1.0.6 feature-only canonical 为兼容底线；同文档可 canonical feature + canonical v2 sketch + 显式 legacy v1 sketch；同一草图不得同时 canonical/legacy；legacy 不静默丢弃；legacy-only 仍 fail-closed；`rowsHash` 覆盖新增行 | CCB |
| **D-SK-10** | 测试/证据 | shared 单测/契约/严格 validator/旧 fixture/负例 + 私有 StandaloneDb/隔离真栈 default-off；按 E0–E4 分级；不以 E1/E2 冒充 E3/E4 | Owner/CCB |
| **D-SK-11** | 回滚 | flag off；回退 additive 类型/validator/版本 bump/私有映射/freeze-bundle 同批；无迁移/无数据改写；旧文档仍按 1.91 语义读取；不得手改 hash | Owner/CCB |

### 6.2 逐项说明

#### D-SK-1 sketch 行 owner 形状

- **推荐**：`HistoryRow` 新增 optional `sketchId: SketchId`，仅允许
  `rowKind='sketch'`；canonical sketch 行必须有且仅有 `sketchId`；
  `featureInstanceId`/`sketchId` 不得同时出现；feature 行仍强制
  `featureInstanceId` 且禁止 `sketchId`。不为草图经 Naming 分配
  `FeatureInstanceId`。
- **理由**：`SketchId` 与 `FeatureInstanceId` 在 wire 上都是 `lbid_` 字符串，
  必须靠字段名/种类显式区分；B-lite D-BLITE-1 只为 feature/plane 分配
  `FeatureInstanceId`，草图复用该字段会污染身份语义；legacy 草图没有
  canonical 身份，只能显式 legacy。
- **待批准点**：字段名 `sketchId` 与品牌（当前 `SketchId = StableId` 别名，
  是否要独立品牌）；是否在未来引入统一 owner envelope（本波不做）；
  sketch 行是否需要额外的 sketch 定义/修订 pin（推荐不引入 `definition`，
  输出 pin 放在端口 revision）。

#### D-SK-2 sketch 输出 ref 形状

- **推荐**：新增 read 投影 `SketchOutputRefV1`：
  `{scope: RefScope, sketchId: SketchId, portId: string,
  outputRevision: number, kind: SketchOutputPortKind}`；`HistoryRowOutputRef`
  在 1.92 schema 版本内接受 feature `OutputRef` 与 `SketchOutputRefV1`
  的 discriminated union；`HistoryPortV1` 同步接受 sketch 端口变体；
  **公共 `history-contract.ts` 的 `OutputRef` 本身不改**（不增加
  `sketchId` 到该形状）。
- **理由**：现有 `OutputRef.featureId: FeatureInstanceId` 是 canonical
  runtime 输出引用（WP-03/DB-03），直接改会波及 reference-target/GS/
  Interop/query 适配器；新增 read 投影变体可以保持 1:1 outputs↔ports、
  旧行逐字不变，且旧 parser 对新键稳定 fail-closed。item 身份
  （RegionId/CurveId/SketchVertexId）不复制进端口，而由 input 边与
  sketch 输出记录承载，避免在树内复制几何/成员列表。
- **待批准点**：union 判别字段（`ownerKind`/`sketchId` 在场）；是否允许
  `outputRevision` 复用正整数品牌（见 D-SK-8）；是否需要在端口上暴露
  `itemIds` 供 UI（推荐不暴露，UI 走 `getSketchV2Output`）。

#### D-SK-3 端口 owner/kind/cardinality

- **推荐**：
  - owner：sketch 端口有显式 `ownerKind:'sketchId'` + `sketchId`；canonical
    sketch 行的所有端口 owner 必须等于行 owner；feature 端口保持
    `featureIdKind:'featureInstanceId'`。
  - 端口类（最小集）：`regions`、`curves`、`wires`、`points`（分别承载
    RegionId/CurveId/CurveId 线集/SketchVertexId 点集）。
  - kind 词表：新 sketch 端口 kind `'region' | 'curve' | 'wire' | 'point'`；
    **region 不映射为任何 `BodyKind`**（不是 B-Rep 片体）。
  - cardinality：`{min:0, max:null}`（空草图/未解算输出合法；`max:null`
    无上界）。
  - role：默认零 `main`（全部 `additional`），因为草图端口没有天然主输出；
    若 CCB 要求单端口类行必须有 `main`，需明确规则，不得由读面猜测。
- **理由**：这些端口直接对应 `SketchOutput` 的 regions/curves/wires/
  vertices；`regionRefs`/`sectionRefs`/`profileRegionRefs`/`pathRefV2`/
  `positionRefsV2` 是既有消费者。复用 `BodyKind` 会把 region 伪装成
  sheet/solid，违反诚实表达；S2-02 的 `main` 规则是为 feature 输出设计的，
  草图不应被强制注入默认语义（D-R5 未决）。
- **待批准点**：kind 词表与 `HistoryPortCardinalityV1` 的扩展方式；
  `main` 规则；是否把 `points` 并入 `curves`（或后续再做）；端口 id
  （`regions`/`curves`/...）是否为固定保留名还是由后端声明。

#### D-SK-4 feature→sketch input 边

- **推荐**：
  - `HistoryRowInputRef` additive 字段（即题述 `regionRef` 的 read 边映射；
    不复用 wire 参数名 `regionRefs`）：
    `sourceRegionRef?: { regionId: RegionId; signature?: string;
    sketchRevision?: number; designHash?: string }`、
    `sourceCurveId?: CurveId`、`sourceVertexId?: SketchVertexId`（按需）。
  - `sourceRowId` = 源 sketch 行的 `rowId`；`portId` = 源 sketch 端口
    （如 `regions`）；`expectedKind` 使用 D-SK-3 词表；
    `expectedOutputRevision` 在消费持久 sketch 输出时**必须显式**；
  - 映射规则：存储的 `RegionRefV2.sketchId` 必须等于源行 `sketchId`；
    `regionId`/`signature`/`sketchRevision`/`designHash` 映射到
    `sourceRegionRef`；`scope` 不复制进树（源行/输出本身带 scope，
    private projection 必须校验 stored scope 与源输出 scope 同文档/
    同 workspace，跨文档 fail-closed）；`paramsVersion` 不入 read edge。
  - `pathRefV2`/`positionRefsV2` 映射到 `curves`/`points` 端口与 item 字段；
    本切片是否一并实现由 CCB 定（region 边优先）。
- **理由**：复用唯一 `HistoryRowInputRef` 与唯一 `RegionRefV2` 语义，不新增
  第二套 Region DTO；item 身份显式、可测试；scope 不入树避免树内第二套
  fully-pinned 持久 scope。省略 revision pin 的“同序求值”豁免不适用于
  已持久 sketch 输出（草图不在同一次 feature 求值中产生）。
- **待批准点**：字段名/形状；持久消费是否必须 pin（推荐必须）；
  item 成员（regionId 是否存在于该 revision 输出）由 shared 还是私有
  backend 校验（推荐：shared 做结构校验，私有 backend/真栈做成员校验；
  若要求 shared 校验，需要在端口 ref 上暴露 itemIds——本波不推荐）。

#### D-SK-5 exactly-one owner 校验

- **推荐**（新 schema 版本 parser）：
  1. `sketchId` 仅允许 `rowKind='sketch'`；canonical sketch 行**恰一**
     owner 且必须是 `sketchId`；`featureInstanceId`/`sketchId` 不得同时
     出现。
  2. 任何 `outputs.length > 0` 的行恰一 owner；feature 行 output owner =
     `featureInstanceId`，sketch 行 output owner = `sketchId`。
  3. 端口 owner 必须与行 owner 一致；feature 端口不得出现在 sketch 行，
     sketch 端口不得出现在 feature 行。
  4. `sketchId` 全树唯一（与现有 `featureInstanceId` 唯一性并列）；重复
     owner 稳定 fail-closed。
  5. legacy sketch 只在 legacy 投影/`legacyRows`，永不进入 canonical
     `rows`；`legacyStableId` 永不变成 `SketchId`。
- **理由**：现状是“有 outputs 必须有 featureInstanceId”，1.92 必须把该
  不变量推广为“恰一 owner 且与行种类匹配”，否则会出现无主输出或双重
  身份；legacy 草图没有 canonical 身份，不能被静默提升。
- **待批准点**：新错误码词表（建议
  `history/missing-sketch-id`、`history/duplicate-sketch-id`、
  `history/sketch-output-owner-mismatch`、
  `history-schema/sketch-port-owner-mismatch` 等，最终由 CCB 单一词表
  裁定，不得裸写近似码）；是否允许 `rowKind='sketch'` 且无输出（推荐
  允许，ports=[]，status 可为 faulted/pending）。

#### D-SK-6 schemaVersion 1.92

- **推荐**：
  - `LubanFeatureRpcInterface.interfaceVersion` **1.91.0 → 1.92.0**
    （additive 列车；1.91 是已签署但未发布的独立列车，本切片按 1.92 新
    列车提案，不二次 bump 1.91）。
  - 新增 shared 内部 schema 常量 `map-history-sketch-owner/1`（或 CCB
    决定的名字），承载 sketch owner/ports/input 的严格 parser 版本；
    **不静默改写** `HISTORY_CONTRACT_VERSION='map-history-contract/1'`、
    `HISTORY_TREE_SCHEMA_VERSION='map-history-tree-schema/1'`、
    `history-tree-read/1` 的既有语义。
  - 当返回结果包含 canonical sketch 行时，使用 additive
    `HistoryTreeReadResultV2` / `history-tree-read/2`（或在 CCB 认可的
    新 read 版本下）；纯 feature/legacy 数据仍返回 1.91 的
    `history-tree-read/1` 形状。`getHistoryTree` 方法名/旧返回形状不变。
  - `getFeatureTree`/v1 写路径/params/schema/REST/IPC 不变。
- **理由**：1.91 的 `/1` 读 DTO 与 parser 被现有 web/backend 消费；把
  sketch 行塞进 `/1` 会让旧客户端在“合法数据”上失败且无法区分“未知
  版本”与“损坏数据”。新版本常量 + additive result variant 让未知值
  fail-closed 且可诊断。
- **待批准点**：版本常量命名；是否必须引入 `HistoryTreeReadResultV2`
  （若 CCB 认为 strict additive 到 `/1` 足够，则须证明旧客户端不会
  静默丢弃 sketch 行）；`@luban-cad/shared` 包 semver 仍 1.0.0（对齐
  机制未建立，属 Owner 决策），本文件不改变。

#### D-SK-7 兼容 / 未知值 fail-closed

- **推荐**：
  - 旧 1.91 严格 parser 遇到 `sketchId`/`ownerKind:'sketchId'`/
    sketch 端口 kind 等新字段：`history/unknown-key`/
    `history-schema/invalid-port`/`history/invalid-row-kind` 等**稳定
    拒收**；不得静默跳过 sketch 行、不得返回部分树、不得把 legacy 行
    混入 canonical rows。
  - 新 1.92 parser 对旧 feature-only canonical + 显式 legacy sketch 数据
    逐字兼容；对缺 `sketchId` 的 canonical sketch 行 fail-closed
    （不读时合成、不从 params 猜、不从 stableId 映射）。
  - 未知未来 owner/kind/端口类 fail-closed；未知 `schemaVersion`
    fail-closed（`history-schema/unsupported-schema-version` 方向）。
  - 握手：1.92 backend 可服务 1.91 web 的旧方法（旧方法/旧数据逐字
    兼容）；1.91 backend 不能服务 1.92 web 的新面（版本不兼容即显式
    失败，不存在“新方法缺失→静默回退”）；R2 精确版本门未实现，本波
    不宣称已保护。
- **理由**：读面是严格 validator；任何“容忍未知”都可能产生假树或
  假成功。WP-02/DB-02 已禁止静默丢弃 deferred/legacy 行，同一原则适用
  于 sketch owner。
- **待批准点**：旧客户端错误呈现方式（typed RPC error vs 握手失败）、
  新错误码与既有三码（`history/read-disabled`、
  `history/read-unavailable`、`canonical-history-base-unavailable`）的
  层级关系（CCB）。

#### D-SK-8 后端映射（v2 sketchId/Naming；v1 legacy）

- **推荐**：
  - **v2 草图身份**：直接使用 v2 设计已持久化的 canonical `sketchId`
    （`lbid_`）；不为草图新分配 `SketchId`，不把 `stableId`/
    `FeatureTreeEntry.id` 映射为 `SketchId`；既有草图零分配、不回填。
  - **sketch 输出**：端口/输出的 revision 取自已持久 1.0.5
    `SketchOutputRecord`/`SketchOutput` 的 `outputRevision`（正整数，
    per-sketch 输出代次）；建议定义独立的 sketch output revision 类型
    （如 `SketchOutputRevision`），**不复用 feature `OutputRevision` 域**，
    避免把两种 revision 混用；`sketchId`/`sketchRevision`/`designHash`
    作为封装 pin 保留。
  - **无持久输出**：sketch 行可以存在但 ports=[]（faulted/pending/
    unavailable），不得读时生成输出或伪造 revision。
  - **input 边**：private projection 从存储的 feature params
    （`regionRefs`/`sectionRefs`/`profileRegionRefs`/`pathRefV2`/
    `positionRefsV2`）派生；仅当源 sketch 行存在、`sketchId` 匹配、
    scope 同文档、pin 可解析时生成；否则显式诊断/不可用，不猜测。
  - **v1 草图**：仍走 legacy 行（`legacyStableId` 或
    `legacy-unresolved`）；不提升、不回填。
  - **写入/事务**：sketch 行/端口/边与设计 params/journal 同
    `EditTxn`（B-lite D-TR-6 不变）；读路径零写/零 rebuild。
- **理由**：B-lite 的身份策略是“新行经 Naming 分配，既有行零分配”；
  草图 v2 身份本来就在设计里持久存在，无需第二套分配。输出 revision
  域混淆会违反 D-TR-4。
- **待批准点**：是否为 sketch 端口引入独立 revision 品牌；私有 BIS
  schema 是否需要 additive 扩展（若需要，另立私有 schema ADR + CCB
  记录，不在本条目内批准）；undo/redo 与 revision 语义沿用 B-lite，
  本波不重定义。

#### D-SK-9 mixed 语义

- **推荐**：
  - B-lite 1.0.6 的 feature-only canonical 仍是兼容底线；1.92 只在
    flag on 且 sketch 已有持久 canonical 身份/输出时产生 canonical
    sketch 行。
  - mixed 文档可同时包含：canonical feature 行 + canonical v2 sketch 行
    + 显式 legacy v1 sketch 行；legacy 行保留 `LegacyHistoryRowV1`
    与诊断，不静默丢弃、不打散顺序。
  - **同一草图不得同时以 canonical 与 legacy 出现**；若检测到两者，
    显式诊断/supersede 规则（复用 D-TR-5 原则；不得产生重复行/第二棵
    树）。
  - legacy-only 文档仍 `history/read-unavailable` +
    `canonical-history-base-unavailable`（无回填）。
  - `rowsHash` 覆盖包含 sketch 行/端口的 canonical rows（B-lite revision
    语义不变；不伪造/不重用旧 hash）。
- **理由**：D-BLITE-2 已确定 mixed = canonical feature + 显式 legacy
  sketch；1.92 只是把“可 canonical 的 sketch”从 legacy 中移出，必须保持
  同一草图唯一表示与 base 诚实。
- **待批准点**：supersede/重复表示诊断码；mixed 的 base 计算范围；
  legacy 行是否进入 `order`/`display`（沿用 WP-02 规则，不另立）。

#### D-SK-10 测试 / 证据

- **推荐测试矩阵**（后续实现；本文件不运行）：

| 测试类 | 关键断言 |
|---|---|
| shared 单元/契约 | `sketchId` owner 解析/校验；exactly-one；feature 行语义回归逐字不变；旧 fixture 双读；未知键/kind/owner fail-closed；output/port 1:1 与 owner 一致 |
| shared 严格 validator 负例 | 缺 sketchId、双 owner、duplicate sketchId、sketch 端口挂 feature 行、feature 端口挂 sketch 行、未知端口 kind、缺 revision pin、跨文档 regionRef、legacy stableId 冒充 SketchId |
| shared 读面 | `HistoryTreeReadResultV1` 旧数据逐字；V2 additive 结果 round-trip；base/`rowsHash` 规则不重定义 |
| 私有 StandaloneDb/隔离真栈 | default off；v2 sketch（1.0.5 output）→ canonical sketch 行/端口；feature→sketch region 边；mixed；v1 legacy；重复/缺失 owner fail-closed；读零写；undo/redo 不重定义；旧 1.91 client 兼容 |
| 证据分级 | E0 静态核对、E1 workspace 单测、E2 私有定向、E3 隔离真栈、E4 产品/发布；不得用 E1/E2 冒充 E3/E4 |

- **理由**：契约变更必须单元 + 契约 + 真栈；读面/私有映射属于跨仓面，
  jsdom-only 不构成完成。
- **待批准点**：哪些负例必须在 shared、哪些必须在私有（成员校验）；
  真栈 fixture 是否使用合成 sketch output（推荐合成、test-only）。

#### D-SK-11 回滚

- **推荐**：独立 flag default off；回滚 = flag off + 同批回退 1.92
  bump/新类型/validator/新 schema 常量/私有映射/freeze-bundle 更新；
  **无数据迁移/回填**，不删除/改写历史；旧文档仍按 1.91 语义读取
  （feature-only canonical + 显式 legacy sketch）；不得手改 hash 或只回退
  部分文件。
- **理由**：additive 契约回滚必须与版本/导出/代码同批，保持 checker
  一致；无迁移使回滚成本可控。
- **待批准点**：回滚演练要求；若私有投影已写 sketch 行（本轮不做），
  回滚是否需要投影忽略标记而非删除数据（推荐忽略 + forward-fix）。

---

## 7. 复用矩阵

| 需求 | 复用资产（仓库相对路径） | 覆盖度 | 决策 | 说明 |
|---|---|---|---|---|
| canonical row/身份/状态/input/output 基础 | `luban-cad/packages/shared/src/modeling/history-contract.ts` | 高 | 复用（新版本扩展） | 9 类 row/5 态；`HistoryRowInputRef`/`HistoryRowOutputRef`；不新建第二套 |
| 行/端口/legacy 投影 | `history-schema.ts` | 高 | 复用（新版本扩展） | `HistoryPortV1`、单/多输出 main 规则、`legacy-unresolved` 基线 |
| 多输出显式 spec/端口 id 语法 | `history-ports.ts` | 中 | 复用 | 端口 id 语法、明确端口、`port-role-conflict` 规则 |
| 读 DTO/严格解析/builder | `history-tree-read.ts` | 高 | 复用（additive V2） | `history-tree-read/1` 不改语义；V2 variant |
| 身份品牌/解析 | `identity.ts`、`identity-v2.ts` | 高 | 复用 | `SketchId`/`RegionId`；**注意 `SketchId = StableId` 别名** |
| sketch 输出形状 | `sketch-ir.ts` 的 `SketchOutput`/`SketchOutputRegion`/`SketchOutputCurve` | 高 | 复用 | RegionId/CurveId/SketchVertexId 与 pin；不复制几何进树 |
| Region 引用/解析 | `identity-v2.ts` 的 `RegionRefV2`、DB-04 resolver | 高 | 复用 | `(scope,sketchId,regionId)` ID-first；signature 仅 matcher |
| 1.0.5 输出读取 | 私有 backend `getSketchV2Output`（已存在，default off） | 中 | 复用 | 只读；不生成/不重建/不写 |
| B-lite 投影/顺序/revision | 私有 1.0.6 `HistoryRowProjection` 等 | 中 | 复用（扩展） | 同 `EditTxn`；无回填；本波不重定义顺序 |
| 读面开关 | `HISTORY_TREE_READ_MODE=off` | 高 | 复用 | 默认 off 不变 |
| 1.91 `getHistoryTree` | `LubanFeatureRpcInterface.ts` | 高 | 复用 | 方法名/旧形状不变 |
| 公共 `OutputRef`/reference-target 适配器 | `history-contract.ts`、`reference-target.ts` | 高 | 不改 | 本波不把 `sketchId` 塞进 `OutputRef` |

**禁止**：第二套 Region/Sketch 引用 DTO；第二棵历史树/执行器/undo；
读时合成 owner/order/item 成员；把 legacy 行升格 canonical；把 region
伪装成 `BodyKind`；把 `stableId` 映射为 `SketchId`。

---

## 8. 跨仓影响

| 仓/层 | 本切片（定义/受理） | 后续实现（default off） |
|---|---|---|
| **public `luban-cad/packages/shared`** | 新增本 AIRR；不改代码/导出/版本/freeze | 1.92 additive 类型/validator/新 schema 常量；按 CCB 记录更新 freeze/bundle/矩阵；shared→backend→web 同批 |
| **public `luban-cad/apps/web`** | 无变更 | 无强制变更；旧 1.91 hook 不调用 sketch-owner 新面；未来读面接线另立 AIRR |
| **public `luban-cad/packages/editor/viewer`** | 无变更 | 无变更 |
| **public `docs/`** | 新增本 AIRR + CCB 受理 + README 索引 | CCB/ARB 记录、冻结矩阵/能力账本同步（按流程） |
| **私有 backend（仓外）** | 无代码变更 | default-off 映射：v2 sketchId/1.0.5 output → sketch 行/端口/input 边；无回填；同 `EditTxn`；读零写；另立私有 ADR/记录 |
| **itwinjs-core / native** | 无变更 | 无变更；不涉及 ACIS/玄机几何内核/玄机约束求解器/libslvs/native ABI |
| **hub/storage/ACL** | 无变更 | 无变更（读路径沿用既有授权） |

**版本**：1.91 已承载 `getHistoryTree`；本切片按 **1.92** 提案；不得在
1.91 或 `history-tree-read/1` 内静默扩展 owner/端口形状。

---

## 9. 兼容 / 版本矩阵（提案）

| backend | web/client | 数据 | 行为 |
|---|---|---|---|
| 1.91 | 1.91 | feature-only canonical / legacy / mixed | 现状；sketch 仍 legacy |
| **1.92** | **1.91** | 旧数据 | 旧方法/旧形状逐字兼容；1.91 web 不调用 sketch-owner 新面 |
| **1.92** | **1.91** | 含 sketch-owner 行（flag on） | 旧 parser unknown-key/invalid-port **稳定拒收**；不静默丢弃/不部分树 |
| **1.92** | **1.92** | 旧数据 | 全部按 1.91 语义可读；不因新版本而升级 legacy |
| **1.92** | **1.92** | sketch-owner 行 | 新 parser 接受；未知 owner/kind/schemaVersion fail-closed |
| 1.91 | 1.92 | 任意 | 新面握手不兼容即显式失败；无“静默回退旧方法” |

- `getHistoryTree` 仍 default off；1.92 不改变该默认。
- `getFeatureTree`/v1 写路径/params 不变。
- R2 精确版本门未实现；本文件不宣称已保护旧客户端。

---

## 10. 回滚 / 安全 / 许可

### 10.1 回滚

- flag off（`HISTORY_TREE_READ_MODE=off` 与任何新 sketch-owner flag 均
  default off）；回退 1.92 bump/新类型/validator/新 schema 常量/私有
  映射/freeze-bundle 同批。
- 无数据迁移/回填；不删除/不改写历史；旧文档仍按 1.91 语义读取。
- 不得只手改 hash；checker 与版本/导出/代码必须一致。

### 10.2 安全

- 读路径零写：无 rebuild/几何求值/ID 分配/params/BIS/cache/journal/
  undo/push/ACL 写；不获取写租约。
- 授权沿用 `feature.read`；未授权拒绝；不新增权限面。
- 失败诚实：缺 owner/pin/持久输出时显式不可用，不伪造行/端口/原因。

### 10.3 许可

- 无 ACIS/玄机几何内核/玄机约束求解器/libslvs 变更；无 native/ABI 变更；无新第三方
  依赖；不涉及 blocked-license 能力接线。

---

## 11. 开放问题

| # | 开放问题 | 当前状态/建议（未批准） | 需要的动作 |
|---|---|---|---|
| 1 | owner 字段 vs 通用 owner envelope | 推荐本波 `sketchId` 字段；通用 envelope 后置 | D-SK-1；CCB/ARB |
| 2 | `SketchId` 品牌独立性 | 当前 `SketchId = StableId` 别名；wire 靠字段判别 | D-SK-1；ARB（若改品牌为 breaking） |
| 3 | sketch 端口 kind 词表 | 推荐 `region/curve/wire/point`；region 不映射 BodyKind | D-SK-3；CCB/ARB |
| 4 | `main` 规则 | 推荐默认零 `main`；单端口类是否强制 main 未定 | D-SK-3；CCB |
| 5 | input 边 pin 必填 | 推荐持久输出必须显式 `expectedOutputRevision` | D-SK-4；ARB |
| 6 | item 成员校验位置 | 推荐 shared 结构 + 私有成员校验；若 shared 校验需暴露 itemIds | D-SK-4；CCB/ARB |
| 7 | read result 版本 | 推荐 `history-tree-read/2` additive；或 CCB 接受 `/1` 严格扩展的证明 | D-SK-6；CCB/ARB |
| 8 | sketch output revision 域 | 推荐独立品牌，不复用 feature `OutputRevision` | D-SK-8；CCB/ARB |
| 9 | 私有 BIS 投影扩展 | 若需要，另立私有 schema ADR + CCB 记录 | D-SK-8；私有 ADR |
| 10 | 新错误码词表 | 缺 sketchId/重复 sketchId/owner 混用/端口 owner 等 | D-SK-5/D-SK-7；CCB |
| 11 | mixed supersede | 同一草图 canonical/legacy 双表示的诊断与排除 | D-SK-9；CCB |

---

## 12. 授权边界与下一步

### 12.1 授权边界

- 本文件在 Owner 2026-12-11 指令下作为 **default-off/test-only** 设计与
  CCB 受理输入；**不授权**产品启用、迁移/回填、产品树接线、发布。
- shared 1.92 代码实现须在 CCB 条目受理后按流程进行；任何实现必须
  default off、无迁移、无数据改写、旧路径逐字兼容。
- CCB 条目 `CCB-20261211-003` 为 Proposed；CCB/ARB 未签署前不是正式
  冻结；Owner 指令不是 CCB/ARB 签字。

### 12.2 建议下一步

1. CCB 受理并 triage `CCB-20261211-003`（additive/版本/双端/冻结计划）；
   Owner/CCB/ARB 对 D-SK-1..11 逐项记录。
2. 若批准：shared 1.92 additive 类型/validator/新 schema 常量 +
   单元/契约/负例/旧 fixture（default off）。
3. 私有 backend 映射与隔离真栈证据（另立私有 AIRR/ADR；无回填）。
4. 任何产品启用/发布/迁移另立 HITL 与 Gate/Release 条件；本波不做。

---

## 13. 不宣称

- 不宣称本文件是 AIRR/ADR 正式批准、接口冻结、CCB/ARB 签收、证据或
  实现完成。
- 不宣称 shared 1.92 已存在/已实现/已冻结；不宣称任何类型/版本/导出面
  已变更。
- 不宣称 canonical sketch 行/端口/input 边已可用；不宣称 sketch
  Region/curve/wire/point 已在树中可读。
- 不宣称 legacy 草图已 canonical 化、stableId 已映射、回填/迁移已完成。
- 不宣称 B-lite 之外的新私有持久化/投影已实现；1.0.6 证据是类别级
  报告值。
- 不宣称产品启用、发布、能力 full 或 Gate/Stage 变化。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

---

## 14. 依据与锚点

- Owner 指令：[`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)
- Typed rows AIRR：[`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)
- B-lite Owner 决策：[`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)
- B-lite 证据：[`AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`](./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md)
- C shadow 证据：[`AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md`](./AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md)
- WP-03：[`AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`](./AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md)
- 基线 R1（DB-02/DB-03/DB-08）：[`AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`](./AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md)
- CCB-20261211-001：[`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)
- 契约变更板：[`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md)（`CCB-20261211-003`）
- 只读源码锚点（不是证据/冻结清单）：
  `luban-cad/packages/shared/src/modeling/history-contract.ts`、
  `history-schema.ts`、`history-ports.ts`、`history-tree-read.ts`、
  `identity.ts`、`identity-v2.ts`、`sketch-ir.ts`、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`

---

*AIRR — AF-2 shared 1.92 Additive Sketch Owner / Ports / Input Edges
（Proposed / Owner-directed implementation，2026-12-11）；default off/
test-only；不迁移/不回填、不产品启用、不改变 v1/1.91 默认；CCB-20261211-003
已受理（未签字）；本文件不构成 AIRR/ADR 正式批准、接口冻结、CCB/ARB 签字
或证据；未修改任何代码/测试/配置/冻结记录；未 commit/push/publish；
Gate 不变。*
