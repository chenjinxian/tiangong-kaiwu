# ADR S4d — v2 草图外部引用写契约（Proposed ADR + AIRR 提纲）

> **状态：Proposed ADR。不是接受、不是批准、不是接口冻结、不是实现授权、不是发布。**
> S4d 在 `../evidence/S4-S5-GATE-MATRIX-2026-12-12.md` 中为 **BLOCKED**：
> 需要**新 ADR + CCB + 配对 backend**；Intersection 还需要 native wrapper/ADR/ctest。
> 本文件只提议契约形状、门禁、分期与证据矩阵；任何实现前仍须切片 AIRR 与 Owner 授权。
>
> 依据：`AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md` §4（外部引用拟议 additive）、§6 S4d；
> `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`（契约列车/CCB 口径）；
> `ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md`（SK-K17）；
> `CONTRACT-CHANGE-BOARD.md`、`INTERFACE-FREEZE-MATRIX.md`。
>
> 分支：`docs/s4b-s4c-s4d-s5-prep`。日期：2026-12-13。
> **证据等级：无新证据。** 外部引用写、Use、Pierce、Intersection 的 E2/E3 均未执行；
> 本文件不宣称任何能力 `supported/full` 或 Onshape 1:1。

---

## 1. 背景与问题

### 1.1 现状（代码事实）

- v2 设计**有**外部引用读面：`SketchExternalRefV2` 含
  `id/derivation/source/sourceRevision/sourceConfig/resolutionState/entityToSource`
  （`sketch-ir.ts:4146-4154`）；source 为全 pin 的 `QuerySpecV2` 或
  `PersistentRefV2`（`:4133-4139`）；`SketchDefinitionV2.externalRefs` 为一等设计事实
  （`:4161-4169`）。
- v2 **写面没有**任何 externalRef op：`SketchEditOpV2` 只有 entity/constraint/relation
  操作（`LubanFeatureRpcInterface.ts:2269-2328`）；编辑 binding 明确排除 external
  （`:2102-2121`）；`createSketchV2` 只建空 externalRefs（`:3131-3133`）；
  `applySketchEdit` 不接受 externalRefs（`:281`）。
- `idMap.kind` 仅 `entity/vertex/constraint/relation`（`:2035-2039`），没有
  `externalRef`。
- 就**公共客户端契约（public client contract）**而言，v1
  `insertSketch/updateSketch.externalRefs` 是**唯一现存写面**
  （`LubanFeatureRpcInterface.ts:1682-1696`）；私有 backend 的持久化/落库实现不在
  本 ADR 的审计范围。S3 已关闭产品入口，且不得作为 v2 回落路径。
- web v1 Use 投影依赖后端重投影（`sketch-use.ts:1-16`）；PIERCE/INTERSECTED/
  SILHOUETTED 仍 `projection-unsupported`/gated。
- 程序 AIRR §4 已提出 `create/update/deleteExternalRef`、external binding、
  `idMap.kind:"externalRef"`、后端生成投影实体、Use 先/Pierce 后/Intersection 分开。

### 1.2 为什么必须 ADR

新增 op kind、binding 变体、idMap kind、后端物化/求解行为与持久化语义，
属于跨仓持久契约变更；按 P0-04/P0-07 与 CCB 规则，不能以 additive 为由跳过 ADR/CCB。

---

## 2. 决策（Proposed）

| 编号 | 拟议决策 | 状态 |
|---|---|---|
| D-S4D-01 | 在 `applySketchEdit` 上 additive 增加 `createExternalRef`/`updateExternalRef`/`deleteExternalRef` 三个 op；`SketchEditBindingRefV2` 增加 `external` 变体；`idMap.kind` 增加 `externalRef` | Proposed；未冻结 |
| D-S4D-02 | 投影/导入实体由 **backend 生成**：`origin`、`externalRefId`、`entityToSource` 只由服务端写；客户端**不得**提交 projected 几何 | Proposed |
| D-S4D-03 | 分三期：**Use 先**（同草图投影）、**Pierce 后**（external binding + 求解约束）、**Intersection 独立**（native 面×平面） | Proposed |
| D-S4D-04 | 所有来源必须**全 pin**（sourceRevision + sourceConfig + scope）；禁止 head/latest；stale/ambiguous/unsupported 一律 fail-closed + 零写 | Proposed |
| D-S4D-05 | 删除 externalRef 默认**拒绝**仍被派生实体/约束引用者；显式级联延期，不在首批契约 | Proposed |
| D-S4D-06 | 全部 op 默认 off；按期设 gate；shared 版本 bump + 配对 backend + 配对发布；依赖 S4c 契约基座 | Proposed |
| D-S4D-07 | 首批只允许 derivation `project`/`use`；`import` 等 S4e 许可；`intersect` 等 native | Proposed |

---

## 3. 拟议契约形状（未冻结）

```text
SketchEditOpV2 +=
  createExternalRef {
    kind: "createExternalRef",
    opId, draftKey,
    derivation: "project" | "use" | "import" | "intersect",
    source: QuerySpecV2 | PersistentRefV2,
    sourceRevision: SketchRevision | VersionRef,   // 必填，全 pin
    sourceConfig: ConfigContext                    // 必填
  }
  updateExternalRef {
    kind: "updateExternalRef",
    opId,
    externalRefId,
    sourceRevision: SketchRevision | VersionRef,   // 必填，全 pin
    sourceConfig: ConfigContext                    // 必填
  }
  deleteExternalRef {
    kind: "deleteExternalRef",
    opId,
    externalRefId
  }

SketchEditBindingRefV2 +=
  { kind: "external", externalRefId, entityId, role? }

SketchEditIdMapEntryV2.kind += "externalRef"
```

**形状规则（提议）**：

- `resolutionState`、`entityToSource`、派生实体 ID **不是客户端输入**；由 backend
  在事务内解析/物化并写入设计。
- `createExternalRef` 的 `sourceRevision`/`sourceConfig` 必填；`source` 必须是
  versioned `QuerySpecV2`/`PersistentRefV2`；不允许 v1/unversioned 形状。
- `updateExternalRef` 只做**重新 pin**；`sourceRevision` 与 `sourceConfig` 两者均
  **必填**，省略或只给其一即 partial pin → 稳定拒绝
  `sketch/external-ref-source-invalid`（名称待 CCB 定稿）+ 零写；更换 source
  身份应 delete + create，避免“同一 externalRef 两套来源”。
- `external` binding 只允许用于显式批准的约束（首批为 Pierce）；Use 不使用 binding；
  binding 指向的 `entityId` 必须是该 externalRef 已物化的实体，且 `externalRefId`
  必须存在且 resolved。
- 首批 `derivation` 只开 `project`/`use`；`import` 受 S4e 许可/字体门；`intersect`
  受 native 门。
- `deleteExternalRef` 首批无 cascade 字段；级联删除延期（见 §4.5）。

---

## 4. 语义

### 4.1 Use（第一期）

1. 客户端发 `createExternalRef`（derivation `use`/`project`，source 全 pin）。
2. backend 解析 source（同草图/同 Part Studio 优先）、分配 `externalRefId`、
   物化投影实体（`origin:"projected"`、`externalRefId`、`entityToSource`）、
   设置 `resolutionState`。
3. `idMap` 返回 `draftKey → externalRefId`；派生实体 ID 由设计读面回读，
   不进入 `idMap`（避免第二套身份通道）。
4. 客户端不得提交 projected 几何；不得把投影结果当本地草稿。
5. 一次提交 = 一个有序批次 = 一次 undo；失败零写。

### 4.2 Pierce（第二期）

- 在已存在的 externalRef/派生实体上增加 `external` binding 的 `pierce` 约束；
  外部实体不进入草图 DOF，求解语义必须与 solver-neutral 契约一致。
- 首批不允许用 `createExternalRef` + `pierce` 在同一批构造（因为派生实体 ID 要等
  后端物化）；同批原子性（`draftExternalRef`）作为开放问题，需 E2 证据后再加。
- 若 backend 选择“externalRef 派生语义”而非 binding，必须给出与求解器一致的
  DOF/状态映射，不得两套。**推荐 binding 方案。**

### 4.3 Intersection（独立期）

- 面/曲面×草图平面的交线投影属于 native 能力；当前缺 native wrapper/ADR/ctest
  （Gate matrix S4d 行），SK-K17 live `not-collected`。
- 在 native ADR/ctest 与 evidence 通过前，`derivation:"intersect"` 保持 gate off，
  parser 稳定拒收；不接假入口。

### 4.4 Stale / ambiguous / unsupported

- **读**：`resolutionState` 是设计事实，读面原样暴露；未 resolved 的外部实体按
  既有 shared 规则 profile-ineligible（`sketch-ir.ts:5325-5361`）。
- **写**：任何编辑（几何/约束/删除）触碰到 stale/ambiguous/unsupported 引用 →
  fail-closed + 零写；唯一合法修复是 `updateExternalRef` 重新 pin。
- **重新 pin**：必须给出新的完整 sourceRevision/sourceConfig；解析失败、拓扑映射
  不唯一或 source 不再支持 → 失败零写；不得自动选第一个匹配（ambiguous 必须显式
  消歧）。
- **稳定码（提议名，CCB 定稿）**：`sketch/external-ref-stale`、
  `sketch/external-ref-ambiguous`、`sketch/external-ref-unsupported`、
  `sketch/external-ref-in-use`、`sketch/external-ref-source-invalid`、
  `sketch/unsupported-derivation`、`sketch/external-ref-disabled`。

### 4.5 删除与级联

- `deleteExternalRef` 默认：若仍有派生实体（`externalRefId`）或约束 binding 引用，
  返回 `sketch/external-ref-in-use`，零写。
- 显式级联**不在首批契约**；若未来开放，必须在同一批次内 tombstone 派生实体、
  删除依赖约束、报告所有被删 ID，并保持一次 undo；不得静默部分删除。
- `updateExternalRef` 若导致派生实体无法映射，按 stale/ambiguous fail-closed，
  不做隐式重绑。

### 4.6 Pinning、scope 与 ACL

- **sourceRevision**：必填；非负 revision，或 pinned `VersionRef`
  （changesetId/changesetIndex/namedVersionId 恰一）；禁止 head/latest/空值。
- **sourceConfig**：必填 `ConfigContext`（default 或 named + revision）；
  不得省略或由 backend 猜默认。
- **scope**：由 `QuerySpecV2`/`PersistentRefV2` 自带的 scope 固定；跨文档/
  跨 Part Studio 必须显式 scope + ACL；首期建议只允许同 Part Studio。
- 解析在 backend 事务内进行；客户端只提交 pin，**不得**提交解析结果、
  `resolutionState`、`entityToSource` 或派生实体几何。
- source revision/config 变化 = 新 pin；`updateExternalRef` 必须同时显式给出新的
  `sourceRevision` 与 `sourceConfig`；省略或 partial pin（缺一）一律拒绝并零写，
  **不得隐式刷新到新 head，也不得以 default config 补齐**。

### 4.7 事务 / undo / 安全

- 一次确认 = 一次 `applySketchEdit` = 一个 `EditTxn` = 一次 undo；投影/物化/
  求解在 backend 内完成；失败全有或全无。
- 沿用 session/ACL/写租约/文档版本门；跨文档 source 必须有显式 scope 与 ACL；
  不新增第二写 RPC、不回落 v1 `updateSketch`。
- 审计/日志不记录密钥或私有 source 细节。

### 4.8 Gate 与 default-off

拟议 gate（**名称/值待 CCB**，不是已存在 gate）：

- `SKETCH_V2_EXTERNAL_REFS=off`（主开关；off/非法 → 解析前拒收、零写）
- `SKETCH_V2_EXTERNAL_USE=off`
- `SKETCH_V2_EXTERNAL_PIERCE=off`
- `SKETCH_V2_EXTERNAL_INTERSECT=off`（另需 native gate）

web 侧建议 `VITE_SKETCH_V2_EXTERNAL_REFS` 默认 off；工具/入口保持禁用。
现有 v2 的 11 个 gates（S3 §8）仍是前提，不得以上述 gate 替代。

---

## 5. 跨仓影响、X 项与配对发布

| 仓/层 | 契约 | schema/迁移 | 测试 | 发布 |
|---|---|---|---|---|
| shared | 新 op/binding/idMap kind；严格 parser | 无（设计 JSON additive） | parser 正/负 | producer 先发 |
| 私有 backend | dispatcher/parser、投影/拓扑解析、物化、solver DOF、stale/ambiguous、output/region、ACL/租约/undo | 无 schema 迁移 | StandaloneDb + E2（私有证据） | paired |
| web | 规划器/UI 后期接入；不使用 v1 回落 | 无 | 单测 + E3 | consumer 后发 |
| native | Intersection wrapper/ctest | 无公共 schema | native ctest | 独立 ADR |
| Hub | 无 | 无 | — | — |

**跨仓 X 项（shared/backend/native；编号由 A0 分配；当前最新登记为 X-42）**：

1. shared 外部引用契约与 parser（SP1）。
2. backend externalRef dispatcher/校验/ID 分配/物化。
3. backend 投影与拓扑解析、stale/ambiguous 检测、solver DOF 排除。
4. backend output/profile/region 重算与 undo 分组。
5. native Intersection 面×平面 wrapper + ctest（仅 Intersection）。

**配对发布**：shared 版本从 `1.92.0` bump（train 由 CCB 定）→ backend →
web；release manifest/provenance 可查；旧 backend 对新 op/binding 严格拒绝；
公开仓不出现私有源码/路径/native 证据。

**依赖 S4c 契约基座**：S4d 与 S4c 都改 `SketchEditOpV2`/binding/idMap/parser 与
实体 profile 规则；**不得开两条并行 shared train**。S4c 的 `entityClass`/kind 决策
（`S4C-DECISION-PACKET-2026-12-13.md`）必须先定或与 S4d 在同一 CCB 会话冻结基座。

---

## 6. 分期、门禁与证据

| 期 | 内容 | 前置 | Gate | 证据 |
|---|---|---|---|---|
| P0 契约 | 本 ADR 接受 + CCB + 版本 train + parser 形状 | S4c 基座决定 | 无（未实现） | 无 |
| P1 Use | createExternalRef(project/use) + 后端物化 | P0；paired backend；ACL/租约 | `..._USE=on` | E1 parser（含 create/update 省略或 partial pin 负例）+ E2 Use + E3 |
| P2 Pierce | external binding + pierce 求解 | P1；solver DOF 映射；live 证据（见 open question） | `..._PIERCE=on` | E2/E3 Pierce |
| P3 Intersection | native 面×平面投影 | native ADR/ctest；SK-K17 accepted/blocked-evidence | `..._INTERSECT=on` | native + E2/E3 |
| P4 级联删除 | 显式级联（可选） | P1；in-use 语义稳定 | 另开 CCB | E2 负例 |

任何一期未满足 gate 都保持 off；真栈未执行写“未执行”，不写 PASS。

---

## 7. 测试/证据矩阵

| 层 | 用例 | 状态 |
|---|---|---|
| shared 单测 | create/update 全 pin 必填（update 省略或 partial pin 拒绝）；无 head/latest；unknown key 拒绝；derivation 分期；external binding 在 Use 拒绝；`idMap.kind:"externalRef"`；客户端不得提交 projected 几何/entityToSource | 未执行（契约未写） |
| backend StandaloneDb（私有） | create→物化；update 重 pin；stale/ambiguous/unsupported 零写；删除 in-use 拒绝；ACL/租约；undo/redo；冷重开；output/profile/region | 未执行（私有 X 项） |
| web 单测 | gate off 零发送；不构造 projected 几何；Pierce binding 只在 P2 开放；失败零本地 head | 未执行 |
| E2 隔离真栈 | P1 Use；P2 Pierce；负例：stale、ambiguous、unsupported、in-use、gate off | 未执行 |
| E3 产品 e2e | Use/Pierce 入口、undo、冷开、下游特征消费 | 未执行 |
| Intersection | native ctest + E2/E3；SK-K17 | 未执行（native 缺口） |

**负路径必须覆盖**：create/update source 非全 pin（update 省略 `sourceRevision`/
`sourceConfig` 或只给其一 = partial pin）、来源删除/重建导致 stale、查询多匹配导致
ambiguous、kind/source 不支持、删除被引用行、re-pin 后拓扑映射失败、gate off、
无租约/无 ACL。全部要求零写。

---

## 8. 回滚

- 关闭 external gate + web fail-closed；新 op/binding 被旧 backend 严格拒绝。
- 已写 externalRefs 保持**只读可见**；不回落 v1 `insertSketch/updateSketch`。
- v2-only 文档回滚仍按 ADR-FT-08：需要 paired backend 回滚或恢复，不是简单 revert。
- 无 schema 迁移/回填；release manifest 固定配对版本。

---

## 9. 不宣称

- 本文件不批准 S4d、不冻结接口/schema/版本、不授权实现。
- 不宣称 externalRef 可写、Use/Pierce/Intersection 可用、求解/输出/region 闭环、
  E2/E3 通过或能力 `supported/full`。
- 不宣称 Onshape 1:1；Help/摘要不是 live 证据。
- 不包含私有源码、私有路径、native 证据、密钥或客户数据。

---

## 10. 开放问题

1. **Pierce 同批原子性**：`createExternalRef` 与 `pierce` binding 能否同批？
   若能，需要 `draftExternalRef` 或后端在同一 op 序列内解析派生实体；若不能，
   用户命令是否会变成两次 undo？需 E2 证据与 CCB 决定。
2. **跨文档 source**：scope/ACL/租约如何在 externalRef 上表达；是否首期限同 Part Studio。
3. **re-pin 拓扑变化**：source 拓扑改变导致 `entityToSource` 无法稳定映射时，
   哪些情况允许自动重映射，哪些必须 fail-closed。
4. **级联删除**：是否永远不做，或只允许显式、带报告的级联。
5. **Use/Pierce live 证据编号**：现有文档只定位到 SK-K17（Intersection）；
   Use/Pierce 的 W0-A 行需在开工前补齐编号与验收。
6. **import derivation**：与 S4e 许可/字体门的关系。
7. **派生实体 idMap**：当前提议只回 `externalRefId`，派生实体走设计读面；
   若产品需要同批引用，需另议。
8. **output stale 映射**：与 S4f 的 outputState/undo 分组如何对齐。

---

## 11. 后续 AIRR 提纲（实现授权前必须补齐）

每个 phase 的 AIRR 至少包含：

1. **范围/非目标**：精确 op/derivation/binding；不包含的 v1 wire 删除（S5）。
2. **复用矩阵**：itwinjs-core、editor、viewer、shared、私有 backend、native、
   Hub；逐项“复用/扩展/不适用”。
3. **接口判定**：op/binding/idMap 字段；additive/default-off/版本 bump/CCB/ADR；
   producer→backend→web 顺序。
4. **写路径**：只 `applySketchEdit`/`createSketchV2`/`deleteSketchV2`/
   `getSketchDesign`/`getSketchV2Output`；不新增第二写 API、不回落 v1。
5. **事务/undo/HITL**：一次确认=一个批次=一次 undo；失败零写；破坏性操作
   （删除、re-pin、级联）预览→确认。
6. **测试/证据**：shared parser 正/负、backend StandaloneDb、E2/E3、负路径、
   独立 runner；“未执行”声明。
7. **回滚**：gate off、web fail-closed、已写数据只读、配对 backend 回滚。
8. **文档**：能力账本/overrides、接口冻结矩阵、contract bundle、`docs/README`
   同 PR；不写私有证据。
9. **跨仓 X 项**：编号、owner、交付顺序、配对 release。

---

## 12. 参考

- [S4/S5 剩余门禁状态矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)（S4d 行）
- [AIRR S4 v2 补齐计划](AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md) §4/§6
- [S4c 决策包](S4C-DECISION-PACKET-2026-12-13.md)（契约基座依赖）
- [ADR-P1A 草图关系草案](ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md)（契约列车/CCB）
- [ADR-P1A Intersection/Quadrant 草案](ADR-P1A-INTERSECTION-QUADRANT-CONSTRAINTS-DRAFT-2026-12-08.md)（SK-K17）
- [ADR-FT-08 单轨 v2-only](ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md)
- [AIRR FT-08 / S3 v2-only 产品路线](AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md) §8（现有 11 gates）
- [契约变更板](CONTRACT-CHANGE-BOARD.md)、[接口冻结矩阵](INTERFACE-FREEZE-MATRIX.md)
- 代码：`luban-cad/packages/shared/src/modeling/sketch-ir.ts`、
  `src/rpc/LubanFeatureRpcInterface.ts`、`src/rpc/v2-fields.ts`；
  `luban-cad/apps/web/src/modules/part-studio/internal/sketch-use.ts`
