# ADR-P1A：共享顶点 / Merge 编辑 op 与 IR lineage（C13 闭环 Region 前置）

- 标题：P1-A shared-vertex / merge 编辑 op、solved result lineage owner 与
  conic 闭环 Region 的 schema/语义/失败/证据就绪性
- 日期：2026-12-08
- 状态：**Draft / Pending Owner/ARB/CCB；不是批准、不是实现授权、不是证据、
  不是能力 full、不是 1:1、不是 Gate/Stage/release。**
- 任务：`V2-C03`（`docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md:56`）；
  依据 `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
  §8.4 的脱敏审计结论。
- 关联：
  - `ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`（§2.1.1
    共享顶点身份、§2.3 solver-neutral IR、§2.4 `SketchOutput`）
  - `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`（§3.6 共享顶点、
    §7 profile/Region）
  - `ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`（D-21.3/D-21.6/D-21.13）
  - `ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`（§2.4、§3 Region 身份）
  - `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`（C-02/C-03/C-06/C-07）
  - `SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`（§4 链/闭环/Region）
  - `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
  - `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`
- 影响仓：`luban-cad/packages/shared`（RPC DTO、validator、IR、profile/Region
  契约）、私有 modeling-server（设计编辑/持久化、solver dispatcher、profile/output
  producer；仓外，类别级）、`luban-cad/apps/web`（merge 工具/选择/文案）、
  `viewer`（显示/预览）；`editor`/`itwinjs-core`/`imodel-native` 预期不改。
- 公共边界：本文只使用公开契约与类别级事实；不包含私有源码路径、密钥、native
  构建证据或客户数据。私有 MS 实现事实在公开仓不可独立验证，只作类别级背景引用。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
  无 release；W0 accepted=0。** 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）
  保持 blocked。

> **决定性约束（全文适用）**：在本文获批并由 CCB 批准配对实现之前，
> **conic 闭环 Region 保持 fail-closed**；`applySketchEdit` 继续稳定拒收共享顶点/
> merge 语义，profile/Region 提取继续只支持开放 wire 与既有单 owner 闭环，
> 不得以自动 weld、坐标闭合或占位 Region 绕过。

---

## 0. 结论摘要（评审用）

| 问题 | 结论 |
|---|---|
| shared 设计模型是否支持共享顶点？ | **支持**。`SketchVertex.sharedOwners`、canonical 排序、双向 owner 校验、v1/v2 双读均已存在（D-2026-12-08-04）；旧单 owner 行的 canonical JSON/designHash 不变。 |
| v2 编辑 op 是否能产生共享顶点？ | **不能**。`SketchEditOpV2` 只有 `createEntity/updateEntity/deleteEntity/createConstraint/updateConstraintDimension/deleteConstraint`；`createEntity` 只携带 geometry，没有顶点附着、merge、split 或 ownership 变更能力。 |
| 共享 vertex ID 是否会破坏 solved 结果？ | **会**。`SketchSolvedVertex` 要求每个 `vertexId` 唯一（validator 拒绝重复）；生产 dispatcher 按 entity 派生顶点，遇到共享 vertex ID 会产生重复 solved vertex 行；solver-neutral IR 也不含设计 lineage owner，result producer 不能据 IR 唯一确定 `entityId/role`。 |
| conic 闭环 Region 是否可表达？ | **当前不可表达**。conic `closedByKind:false`、`sampleConic` 要求 start≠end；闭环只能由持久顶点身份成链。由于没有共享顶点/merge 编辑 op，conic + line/arc 的闭环无法通过 `applySketchEdit` 写入；单 conic 开放 wire 不受影响。 |
| 推荐方案？ | **A**：`createEntity.vertexAttachments`（创建期附着既有/同批顶点）＋ `mergeVertices`（显式合并既有顶点）的 additive op 组合；`splitVertex` 后置。solved lineage 首选**服务端 restamp**（不改 IR），备选 additive IR `vertexLineage`。Region 闭环复用 shared `assembleSketchProfileChains`。 |
| 是否可在本 ADR 批准前实现 conic 闭环 Region？ | **不可**。必须等 ADR 批准 + shared/私有配对实现 + 失败/undo/冷开/真栈证据 + CCB；在此之前保持 fail-closed。 |
| 与 S1/S2 的关系？ | 合并只改变 ownership/lineage，不铸造 survivor 新 ID；source ID tombstone、不复用（S1 身份）。merge/split 是普通 `applySketchEdit` 有序批次：一次事务、一个 undo group、一个 CommandJournal 事件，无第二 high-water（S2 history）。 |

---

## 1. 问题与证据

### 1.1 公共契约事实（file:line）

> 源码核对基线：`luban-cad/packages/shared/src/modeling/sketch-ir.ts`、
> `.../rpc/LubanFeatureRpcInterface.ts`、`.../rpc/v2-fields.ts`、
> `.../sketch/conic.ts`（2026-12-08 工作树）。

| # | 事实 | 公共证据 | 影响 |
|---|---|---|---|
| E1 | 设计模型允许一个 `SketchVertexId` 由多个 entity 共同拥有；`ownerEntityId`/`role` 是 lineage root owner 与 role，`sharedOwners` 记录 co-owner | `sketch-ir.ts:435-444`（`SketchVertexSharedOwner`）、`:446-472`（`SketchVertex.sharedOwners`）、`:481-510`（owner 查询 helpers） | 共享顶点不是新身份层；merge 的目标状态已可表达 |
| E2 | v2 parser 强制 `sharedOwners` canonical：非空、按 entityId code-unit 严格升序、无重复、不含 lineage owner；`entity.vertexIds` 与 owner 双向一致 | `sketch-ir.ts:3314-3415`（`parseSharedVertexOwners`）、`:4295-4381`（v2 vertex parse）、`:4384-4426`（entity.vertexIds ↔ owner 双向校验） | 任何 op 只需生成合法的 ownership 终态；不需要新 schema |
| E3 | v1 dual-read 也解析 `sharedOwners`；旧单 owner 行逐字不变 | `sketch-ir.ts:3540-3623` | 旧文档可读；迁移不自动合并 |
| E4 | v2 可写 kind 白名单已含 `conic`；conic geometry 为 start/control/end + rho | `v2-fields.ts:605-617`、`sketch-ir.ts:691-697` | conic 是 v2 additive kind；但闭环仍受共享顶点能力约束 |
| E5 | conic `closedByKind:false`，profile 资格为 `normalCurve`；闭合不由 kind 断言 | `sketch-ir.ts:780-795`（`:794` 为 conic 行） | 单 conic 不自动闭合；闭环需按顶点身份成链 |
| E6 | `sampleConic` 确定性采样；start 与 end 必须不同；rho 有限且 0<rho<1；默认 0.5 | `luban-cad/packages/shared/src/sketch/conic.ts:37-40`（默认 rho、64 段→65 点）、`:112-197`（采样/校验） | conic 边界采样可确定性复现；自闭合 conic 会被拒绝 |
| E7 | v2 编辑 op 集合没有顶点创建/附着/合并/拆分/ownership 变更；`createEntity`/`updateEntity` 只携带 geometry | `LubanFeatureRpcInterface.ts:1728-1769`（`:1730-1735` createEntity、`:1736-1741` updateEntity） | 相邻实体无法通过编辑 API 引用同一 vertex ID；闭环不可表达 |
| E8 | 编辑 op key 白名单严格；未知 op 直接 `rpc-v2/invalid-sketch-edit-op`；`createEntity` 只有 `kind/opId/draftKey/entityClass/geometry` | `v2-fields.ts:628-645`、`:1161-1171`、`:909-948` | 新 op 必须 additive 契约变更；旧客户端/旧 backend 对 merge op fail-closed |
| E9 | `SketchEditIdMapEntryV2.kind` 已包含 `"vertex"`，但没有任何 op 产生跨实体共享 ownership | `LubanFeatureRpcInterface.ts:1635-1639` | 契约预留了顶点身份回传，但共享语义未落地；draft vertex 的 idMap key 规则仍开放 |
| E10 | solved vertex 每个 `vertexId` 只能一行；重复即 `sketch/duplicate-id` | `sketch-ir.ts:698-710`（`SketchSolvedVertex`）、`:7071-7101`（`validateSolvedGeometry`，重复检查 `:7086-7093`） | dispatcher 若按 entity 派生共享顶点，会产生非法 solved 结果 |
| E11 | `SketchOutput.vertices` 与 solved vertices 逐项 1:1；每行只有一个 `entityId/role` | `sketch-ir.ts:7529-7534`、`:7766-7783`（`createSketchOutput`）、`:7814-7906`（`validateSketchOutput`） | lineage 必须收敛为单行；不能把 `sharedOwners` 复制进 output |
| E12 | solver-neutral IR 的 entity vertices 只有 `{id, role}`；IR key 白名单与 vertex key 白名单固定为 `["id","role"]` | `sketch-ir.ts:7969-7990`、`:8021-8042`、`:1821-1849` | IR 不含 lineage owner；result producer 无法从 IR 唯一得到 `ownerEntityId/role` |
| E13 | IR 允许同一 vertex ID 出现在多个 entity；validator 构建 `(entityId, role)` owner 列表，但无 root/lineage 标记 | `sketch-ir.ts:8072-8083`、`:8341-8356`、`:8287-8313` | solver 变量可唯一，但 result lineage 需额外规则 |
| E14 | profile 闭环只按 `startVertexId === endVertexId`；装配器已支持 shared vertex、degree≤2、self-loop 边 | `sketch-ir.ts:5210-5243`、`:5363-5374`、`:5517-5760`（`assembleSketchProfileChains`） | Region 侧装配能力已在 shared；缺口在上游表达与 solved lineage |
| E15 | 相邻 edge 边界采样必须在 shared vertex 处相接；否则 `sketch/profile-near-miss`，不自动闭合 | `sketch-ir.ts:5677-5694`、`:5728-5744` | 采样端点必须精确使用 solved vertex 位置；显示容差不得闭合 loop |
| E16 | solid profile 请求对开放 wire、自交、退化、分支 fail-closed；Region ID-first、无 area/index 回退 | `sketch-ir.ts:6033-6108`、`:7938-7961`、`:7544-7551` | 无伪 Region；conic 开放 wire 不得被下游当 Region |
| E17 | RPC `interfaceVersion = "1.90.0"`（工作树；1.89.0 为上一列车） | `LubanFeatureRpcInterface.ts` | 任何 op/DTO/IR 语义变更需版本列车 + freeze/bundle + 配对发布 |

### 1.2 私有审计结论（类别级，脱敏；公开仓不可独立验证）

> 来源：`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` §8.4
> （2026-12-08）。以下只写模块类别，不写私有路径/源码/native 证据。

1. **私有 v2 设计编辑/持久化模块**：conic 白名单、三顶点（start/end/control）
   推导、idMap、删除保护、开放 wire profile/output 已按 C13 最小切片实现，
   默认 off；**闭环/退化 fail-closed**。
2. **私有 v2 solver dispatcher/worker 模块**：conic 第一切片可行（三 point +
   rho 重建）；但对**共享 vertex ID** 会按 entity 派生 duplicate solved vertex
   行；solver-neutral IR 不携带设计 lineage owner，result producer 不能据 IR
   唯一回填 `entityId/role`。
3. **私有 profile/Region 提取模块**：conic 采样（65 点）与开放 wire 已实现；
   闭环 Region 当前不可表达，原因是编辑 op 无共享顶点/合并能力，而不是装配器
   缺少 ID-based 闭环规则。
4. **单 conic 开放 wire 不受影响**；任何“闭环 Region 已完成”的声明都不成立。
5. 私有证据级别：私有 317 tests + native smoke 仅覆盖开放 wire 切片；
   **没有**共享顶点/merge/闭环 Region 证据；不得引用为本文实现/批准证据。

### 1.3 缺口因果链

```text
设计 schema 已允许 sharedOwners
  └─ 但 v2 编辑 op 无 create-time 顶点附着 / merge / split
       └─ 相邻实体不能引用同一 SketchVertexId
            └─ 闭环链无法写入设计（conic 只能开放 wire）
                 └─ dispatcher 对共享 ID 若出现则产出重复 solved 行
                      └─ IR 无 lineage owner，result 不能唯一回填 lineage
                           └─ conic 闭环 Region fail-closed
```

**结论**：这不是“Region 提取算法缺失”，而是**设计表达 + 编辑 op + solved
lineage** 三段缺口。Region 装配器已经是 ID-first、shared-vertex-aware；不应
另写第二套提取器。

---

## 2. 范围与非目标

### 2.1 本 ADR 覆盖

1. 共享顶点/merge 编辑 op 的 schema 与语义（创建期附着、显式合并、split 后置）；
2. 顶点 identity/lineage/ownership 的合并规则（survivor、source tombstone、
   `(entityId, role)` 唯一性、位置一致性、绑定重写）；
3. solved result 的 lineage owner 规则（每 vertex ID 一行、`entityId/role` =
   lineage owner；IR 路线的取舍）；
4. Region 闭环/区域提取与 conic 的关系（开放 wire、闭环条件、无伪 Region）；
5. 与 S1 身份、S2 history/undo、CommandJournal、designHash 的关系；
6. 失败矩阵、测试/证据、迁移/回滚、CCB/版本列车与批准前 fail-closed 口径。

### 2.2 非目标

- 不实现代码、不改 shared/私有 backend/web/viewer、不启动真栈；
- 不批准 Slot/Text/Relations/Intersection/Quadrant、G2/G3、TrueForm/ACIS 等；
- 不定义自动 weld、坐标吸附或“按显示容差闭合”的行为（明确拒绝）；
- 不定义 split 的完整产品语义（仅保留 draft 形状与后置条件）；
- 不改变 Region 身份契约（RegionId + signature matcher，见 ADR-MAP-22）；
- 不宣称 conic 闭环 Region、shared-vertex、merge、split、lineage、真栈或
  release 已完成；
- 不改变 G0/G1/G2/G3/Stage 1/release 状态。

---

## 3. 选项与推荐

### 3.1 编辑 op 方案

| 方案 | schema 形态 | 优点 | 缺点/风险 | 结论 |
|---|---|---|---|---|
| **A. 创建期附着 + 显式 merge** | `createEntity.vertexAttachments` + 新 op `mergeVertices` | 覆盖新建闭环（conic+line）与既有曲线合并；无第二套 vertex API；显式、可审计、可 undo | 两个新语法点；位置一致性与绑定重写规则必须严格；外部引用 preflight 未闭合 | **推荐（Phase 1）** |
| B. 通用 vertex CRUD | `createVertex`/`addOwner`/`removeOwner`/`mergeVertices`/`splitVertex` | 表达力最强；UI 可逐步使用 | 公共 surface 大；ownership/角色/绑定组合爆炸；易产生半合并/半拆分 | 后置；不以 Phase 1 交付 |
| C. 在 `updateEntity` 中夹带 vertex 绑定 | update 同时改几何与结构 | 少一个 op | 违反 ADR-MAP-21 D-21.6“结构变化走 delete+create”；容易静默改结构 | **拒绝** |
| D. 自动 weld / 坐标合并 | 客户端或服务端按距离合并 | 用户操作少 | 静默改设计事实；违反 0 silent retarget；不可审计；无法稳定 undo | **拒绝** |

**推荐 A**：`createEntity.vertexAttachments` 让新实体在创建时附着到既有顶点或
同批 draft 顶点；`mergeVertices` 用于把已有顶点显式合并。二者共用同一
ownership 终态与校验规则；`splitVertex` 留作后续（§4.3）。

### 3.2 顶点 identity / merge / split 语义选项

| 决策点 | 选项 | 推荐 | 理由 |
|---|---|---|---|
| survivor ID | 客户端显式 `survivingVertexId` vs 服务端按 createdSeq 选最老 | **显式** | 身份是用户可见/可引用的；确定性但隐式的选择会改变下游指向 |
| source ID | tombstone/不复用 vs alias 表 | **tombstone + 不复用；禁止 alias** | 与 ADR-MAP-05“无第二身份层”一致；跨 feature 引用由 S1/Query 失败关闭 |
| 内部绑定 | 同事务重写到 survivor vs 保留 source ID 等下游猜 | **同事务显式重写** | 0 silent retarget；失败零写；undo 可精确恢复 |
| 位置 | 要求 source/survivor nominal 在 `geometricClosureTolerance` 内 vs merge 时移动几何 | **要求一致；不移动** | 避免 merge 隐式改写其他实体几何；不一致应显式先编辑 |
| 同 entity 两端合并 | 允许（self-loop）vs 拒绝 | **拒绝**（line/conic 等首切片） | `entity.vertexIds` 不允许重复 ID；conic start≠end；自闭合 conic 不是本切片能力 |
| split | Phase 1 实现 vs 保留 draft | **后置** | C13 闭环不依赖 split；split 的新 ID/Region 语义需 live 证据 |

### 3.3 solved result lineage 方案

| 方案 | 做法 | 公共契约影响 | 风险 | 结论 |
|---|---|---|---|---|
| **A. 服务端 restamp（推荐）** | IR 不变；dispatcher/worker 每 vertex ID 只返回一行；MS 用设计 lineage owner/role restamp 后再构造 `SketchSolveResult` | 无 IR schema 变更 | 依赖 dispatcher 去重修复；必须验证重复行/位置冲突；result 不是 worker 自描述 | **Phase 1 推荐** |
| B. additive IR `vertexLineage` | IR 增加 lineage 清单（vertexId → ownerEntityId/role） | IR key/版本/freeze/CCB；旧 parser 需 fail-closed | surface 增大；lineage 是设计派生信息，可能与设计漂移 | 备选；若 ARB 要求 worker 自描述则采用 |
| C. output 复制 `sharedOwners` | `SketchOutputVertex` 增加 sharedOwners | 改 output 形状/hash/消费者 | 第二几何/第二身份层；违反“每 ID 一行” | **拒绝** |

**推荐 A**：solver 变量身份本来就是 vertex ID；lineage 是 result 组装元数据，由
MS（唯一设计权威）回填最符合 S1/单一事实源。若未来 worker 需要独立自描述或
公共 IR 消费方需要 lineage，再走方案 B 的 additive 契约评审。

### 3.4 Region 闭环/提取方案

| 方案 | 做法 | 结论 |
|---|---|---|
| **A. 复用 shared 装配器** | 私有 extractor 由 solved 实体 + 设计 vertex ID 构造 `SketchProfileEdgeInput`，调用 `assembleSketchProfileChains` / `requestSolidSketchProfile` | **推荐**；已有 shared 契约与测试基础 |
| B. 私有自定义提取器 | 绕开 shared，另写一套闭环/嵌套/签名 | **拒绝**；违反单一事实/单一管道，易产生第二 Region 语义 |
| C. 后处理按坐标合并 | 先提取再按距离合并 Region/顶点 | **拒绝**；silent retarget、不可审计、与 ID-first 冲突 |

---

## 4. 提议 schema 与语义（Draft；非冻结）

> 本节是评审输入，不是已批准契约；字段名、错误码与版本列车均需 Owner/ARB/CCB
> 决定。所有 op 必须遵守 P0-05（标准工具/FeatureOp 生命周期）、P0-06（单一
> 设计事实）、P0-10（可撤销）。

### 4.1 `createEntity.vertexAttachments`（创建期附着）

```ts
export interface SketchEditVertexAttachmentV2 {
  /** 新 entity 内的结构角色（如 line 的 start/end、conic 的 start/end/controlPoint）。 */
  readonly role: SketchVertexRole;
  /** 要附着的既有/同批顶点；省略该 role 则由服务端分配新顶点（现状）。 */
  readonly target:
    | {
        readonly kind: "vertex";
        readonly entityId: SketchEntityId;
        readonly vertexId: SketchVertexId;
        /** target 在该 entity 内的角色；必须与 vertex 记录的 owner role 一致。 */
        readonly role: SketchVertexRole;
      }
    | {
        readonly kind: "draftVertex";
        /** 仅引用同批次更早的 createEntity。 */
        readonly draftKey: string;
        readonly role: SketchVertexRole;
      };
}

// createEntity 的 additive 字段：
// readonly vertexAttachments?: readonly SketchEditVertexAttachmentV2[];
```

语义与校验：

1. **字段缺省 = 现状**：不产生共享顶点；`draftKey` 语义不变。
2. **角色完整/合法**：`role` 必须是该 entity kind/geometry 的合法结构角色；
   同一 op 内重复 role 拒绝；未知 role/未知 kind 拒绝。
3. **target 存在性**：`vertex` target 必须存在，`entityId` 必须实际拥有该
   顶点（root 或 co-owner），`role` 必须等于该 entity 对顶点的 owner role；
   `draftVertex` 只能引用同批次更早的 `createEntity`。
4. **位置一致**：新 entity 在该 role 上的 design geometry 点必须与 target 顶点
   `nominal` 在 `geometricClosureTolerance` 内一致；否则零写拒绝。服务端不得
   为通过校验而移动既有顶点/几何。
5. **ownership 终态**：target 顶点的 `sharedOwners` 追加新 entity 及其 role；
   新 entity 的 `vertexIds` 包含 target vertexId；若原为单 owner，则升级为
   shared vertex（canonical 排序由 parser 校验）。**survivor ID 不变**。
6. **不修改 target 实体**：除 vertex ownership/vertexIds 外，既有 entity 的
   geometry/constraints 不变。
7. **同批 all-or-nothing**：与同批次其余 op 一起在一个 EditTxn 内成功或零写。

> 该形态使“创建 conic 时把 start 附着到已存在 line 的 end”成为可能，从而在
> 一个有序批次内写出闭环；不需要先创建再 merge。

### 4.2 `mergeVertices`（显式合并）

```ts
export interface SketchEditMergeVerticesOpV2 {
  readonly kind: "mergeVertices";
  readonly opId: string;
  /** 显式 survivor；其 id/lineage owner/role 不变。 */
  readonly survivingVertexId: SketchVertexId;
  /** 被合并的既有顶点；非空、唯一、不得包含 survivor。 */
  readonly sourceVertexIds: readonly SketchVertexId[];
}
```

语义与校验：

1. **身份**：survivor 保留原 `SketchVertexId`、`ownerEntityId`、`role`；source
   IDs 被移除并 tombstone（永不复用），**不建立 alias/merge 表**。
2. **ownership 合并**：所有 source 的 owner `(entityId, role)` 并入 survivor
   的 `sharedOwners`；若 survivor 已有同一 `(entityId, role)`，或合并后某
   entity 要在 survivor 上持有两个不同 role（结构上无法表达），全部
   **fail-closed**（`sketch/duplicate-id` / `sketch/invalid-value`）。
3. **`entity.vertexIds` 重写**：所有受影响 owner 的 `vertexIds` 把 source ID
   替换为 survivor ID；不得产生重复 ID；每个 owner 必须列出 survivor，且
   survivor 的 `sharedOwners` 必须与 `vertexIds` 双向一致（parser 再次校验）。
4. **绑定重写**：同一设计内所有引用 source vertex ID 的约束/尺寸
   `SketchBindingRef{kind:"vertex"}` 必须显式改为 survivor；`entityId`/`role`
   保持不变；未被 op 覆盖的悬空绑定 → 零写拒绝。
5. **位置规则**：每个 source 的 `nominal` 必须与 survivor `nominal` 在
   `geometricClosureTolerance` 内一致；否则零写拒绝（`sketch/invalid-value`，
   reason `mergePositionMismatch`）。Phase 1 **不允许**在 merge 中移动几何。
6. **同 entity 两端合并**：若合并会使某 entity 的 `vertexIds` 出现同一 ID
   两次（如 line 的 start 与 end、conic 的 start 与 end），拒绝
   （`sketch/invalid-value`，reason `sameEntityVertexMerge`）。这同时封死
   “单 conic 自闭合”路径（conic `closedByKind:false`、start≠end）。
7. **外部引用**：跨 sketch/feature 的 `PersistentRef{kind:"sketchVertex"}` 不在
   本次编辑事务内改写；source ID tombstone 后按 S1 规则 fail-closed
   （`sketch/tombstoned-id` / `sketch/stale-binding`），由 UI 重选。是否在合并前
   做下游引用 preflight 是开放问题（§12 O-5），Phase 1 不得静默改指。
8. **revision/hash/journal**：设计成功提交后 `sketchRevision` +1、
   `designHash` 变化；同一次 `applySketchEdit` 产生一个 CommandJournal 事件；
   undo 恢复全部 vertex rows/`sharedOwners`/`vertexIds`/约束绑定（精确逆）。
9. **output**：merge 后旧 `SketchOutput` 不再当前；按 ADR-MAP-22 第二内部事务
   重新生成；失败时设计保留、下游 `sketch/output-unavailable`。
10. **失败零写**：任一 source 未知、survivor 在 source 中、source 重复、角色
    冲突、位置不一致、绑定悬空、ownership 冲突 → 整批零写并返回稳定码 +
    `opIndex`/`opId`/`path`。

### 4.3 `splitVertex`（后置；仅保留 draft 形状）

```ts
export interface SketchEditSplitVertexOpV2 {
  readonly kind: "splitVertex";
  readonly opId: string;
  readonly vertexId: SketchVertexId;
  /** 要分离出去的 owner entities；保留 owner 仍持有原 ID。 */
  readonly detachEntityIds: readonly SketchEntityId[];
}
```

- 若实现：detached owners 各获得**新分配**的 `SketchVertexId`（不复用）；
  survivor 保留原 ID；约束/尺寸绑定按 owner 精确重写；新旧顶点 nominal 位置
  必须一致；split 同样一事务/一 undo。
- 本 ADR **不批准** split 实现；C13 闭环 Region 不依赖它。需要时另立补充
  ADR 或本 ADR 修订，并补 Region/下游引用语义。

### 4.4 批次、ID 与 undo 语义

| 规则 | 内容 |
|---|---|
| 批次 | 有序、全有或全无；任一 op 失败整批零写；错误含 `opIndex`/`opId`/`path` |
| 事务 | 一次 `applySketchEdit` = 一个 EditTxn = 一个用户可见 undo group 目标 |
| 事务外 | 求解在设计事务外（ADR-MAP-21 D-21.5）；事务内只 reparse/身份分配/一致性写 |
| ID | survivor 不铸造新 ID；source ID tombstone；新 entity/new vertex 由 NamingService 在写事务内分配；客户端不得铸造 `lbid_` |
| idMap | 新建 entity/vertex 返回 stableId；已附着顶点返回既有 stableId；merge 不产生新 ID。draft vertex 的 idMap key 规则仍开放（§12 O-4） |
| base pins | `baseRevision`/`baseDesignHash`/`baseJournalSeq` 全匹配当前 head；stale 零写 |
| undo | undo 后旧 base 不复活；redo 作为新 journal 事件追加，不覆盖历史 |
| output | 设计提交不依赖 output 写；output 失败不反转设计；下游门保持 |

#### 4.4.1 既有 op 与共享顶点的交互（必须显式定义，不得静默）

| 既有 op | 共享顶点场景 | Phase 1 规则 |
|---|---|---|
| `updateEntity` | 更新会移动 shared vertex 的设计位置 | **Phase 1 fail-closed**（`sketch/invalid-value`，reason `sharedVertexMoveRequiresExplicitOp`），除非同一批次有明确、已批准的顶点移动语义并一致更新所有 co-owner entity geometry/nominal；不得只改一个 owner |
| `deleteEntity` | 被删 entity 是 shared vertex 的 co-owner | 同事务重写 `sharedOwners`/`vertexIds`；若仅剩一个 owner，则省略 `sharedOwners`；若 owner 归零，删除 vertex row |
| `deleteEntity` | 被删 entity 是 lineage root owner | Phase 1 需显式 root transfer 或拒绝（`sketch/invalid-value`，reason `lineageRootDeleteRequiresTransfer`）；不得由实现静默改 `ownerEntityId` |
| `deleteEntity` | 被删 entity 被约束/尺寸/RegionRef 引用 | 既有 `sketch/entity-in-use`；无隐式级联 |
| `createConstraint` | 绑定到 shared vertex | 按 `(entityId, vertexId, role)` 精确解析；role 按该 entity 查表；禁止 nearest-point 回退 |
| `updateConstraintDimension`/`deleteConstraint` | 绑定到 shared vertex | 只影响约束/尺寸，不改 vertex ownership/ID |

### 4.5 与现有契约的落点（未来实现 PR；非本 ADR 改动）

| 现有契约 | 当前事实 | 必要变更 |
|---|---|---|
| `SketchEditOpV2`（`LubanFeatureRpcInterface.ts:1728-1769`） | 6 个 op；无 vertex/merge | additive `createEntity.vertexAttachments` 与 `mergeVertices` |
| `SKETCH_EDIT_OP_KEYS`（`v2-fields.ts:628-645`） | 严格 key 白名单 | 新增两套 key；未知 key 仍 fail-closed |
| `SKETCH_EDIT_MAX_OPS_V2`（`v2-fields.ts:594-597`） | 批次上限 1000；binding 上限 256 | 为 `sourceVertexIds`/`vertexAttachments` 增加有界上限（数值 CCB 决定） |
| `SketchEditBindingRefV2`（`LubanFeatureRpcInterface.ts:1695-1706`） | entity/vertex/origin/draft | 不需要新分支；attachment target 复用同一身份形状 |
| `SketchEditIdMapEntryV2`（`LubanFeatureRpcInterface.ts:1635-1639`） | kind 含 entity/vertex/constraint | 不需要新 kind；需冻结 draft vertex key 规则 |
| `SketchDefinitionV2` / `sharedOwners`（`sketch-ir.ts:3765-3776`、`:446-472`） | 设计 schema 已允许共享顶点 | **不新增设计字段**；不新增 paramsVersion 3 |
| `SketchEditErrorCode`（`LubanFeatureRpcInterface.ts:1786-1801`） | 稳定码闭集 | 优先复用现有码 + reason；新增码必须有 i18n/契约测试/CCB |
| solver-neutral IR（`sketch-ir.ts:7969-8042`） | 无 lineage | 方案 A 不改；方案 B additive `vertexLineage` + 版本/白名单/freeze |
| `interfaceVersion`（`LubanFeatureRpcInterface.ts`） | 1.90.0（工作树；1.89.0 为上一列车） | additive minor bump 已在工作树落地；CCB 未签字/未发布 |

---

## 5. solved result 与 IR lineage

### 5.1 不变量：每 vertex identity 一行

- solver 变量身份 = `SketchVertexId`；shared vertex 在 solver 中仍是**一个**变量
  （ADR-MAP-05 §2.3、ADR-MAP-21 D-21.13）。
- `SketchSolvedGeometry.vertices` 与 `SketchOutput.vertices` 每个 vertex ID
  **恰好一行**；`entityId`/`role` 取设计 lineage owner/role；不得复制
  `sharedOwners`、不得按 owner 复制几何。
- 同一 vertex ID 的多行若位置不一致 → `sketch/solve-envelope-invalid`，不得
  取第一行/最后一行/按 entity 排序。
- `solved`/`underConstrained` 结果必须覆盖设计中所有参与 profile 的实体的
  顶点；缺失/多余行 fail-closed。
- `solvedHash` 在 lineage restamp 之后计算；最终 ID 复现规则沿用
  `SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md` §2.6，不新增第二套哈希。

### 5.2 方案 A：服务端 restamp（推荐，Phase 1）

1. IR **不变**；dispatcher/worker 由 `entity.vertices[{id, role}]` 得到
   `(vertexId → owners[])` 映射（现状 `sketch-ir.ts:8341-8356`）。
2. worker 结果按 vertex ID 收敛为一行；若内部产生多行，必须验证位置在 solver
   tolerance 内一致，否则 fail-closed（不得静默选一个）。
3. MS 用设计 `SketchVertex.ownerEntityId/role` 回填最终
   `SketchSolvedVertex.entityId/role`，再构造 `SketchSolveResult`。
4. 校验：每个 solved vertex ID 在设计中存在且 owner/role 一致；无重复；无
   `sharedOwners` 泄漏；`SketchOutput.vertices` 1:1。
5. 该方案不改变公共 IR，不需要 IR 版本 bump；但需要私有 dispatcher/worker
   修复与共享 validator 测试。

### 5.3 方案 B：additive IR lineage（备选）

若 ARB 要求 worker/result 自描述，可在 IR 增加非求解元数据：

```ts
// additive；仅当 shared vertex 存在时出现
readonly vertexLineage?: readonly {
  readonly vertexId: SketchVertexId;
  readonly ownerEntityId: SketchEntityId;
  readonly role: SketchVertexRole;
}[];
```

约束：

- 不进入 solver 数值输入；不改变变量身份；不是设计事实。
- 必须与 entity vertices 的 owner 集合一致；未知/缺失/重复 fail-closed。
- `SKETCH_IR_KEYS`/`SKETCH_IR_VERTEX_KEYS` 与 `irVersion` 版本策略需 CCB；
  旧 parser 对未知 key fail-closed，不得 strip。
- `vertexLineage` 不进入 designHash；进入 solve envelope/`solvedHash` 的方式需
  与结果组装顺序一致（建议 restamp 后再算 hash）。

### 5.4 与 IR/输出形状的关系

- **不**把 `sharedOwners` 加入 `SketchSolvedVertex`/`SketchOutputVertex`；
  output 仍是单行 + lineage owner/role（ADR-MAP-21 D-21.13）。
- Region signature 使用 `SketchOutputCurve`/edge token，不使用 lineage owner；
  lineage 只影响 `SketchOutput.vertices` 行内容与 solvedHash，不改变 Region
  token/签名语义。
- `SketchOutput` 的 `validity`/`outputEligible` 规则不变（under 不可下游消费）。

---

## 6. Region 闭环与区域提取

### 6.1 闭环规则（不新增第二套）

1. 每个实体按设计 vertex roles 生成 profile edge：
   `startVertexId`/`endVertexId` 来自持久顶点身份；`boundaryPoints` 来自
   solved geometry（conic 用 `sampleConic` 的确定性采样）。
2. 闭环只按 `startVertexId === endVertexId`；坐标近重合但 ID 不同 → 开放
   wire + `sketch/profile-near-miss`；不得自动闭合。
3. shared vertex 处 incidence 必须 ≤2；超过 → `sketch/profile-branching`。
4. self-loop edge（circle/ellipse/regularPolygon/rectangle 等 `closedByKind`）
   走既有单边闭环路径；**conic 不在本切片 self-loop 资格内**。
5. 相邻 edge 的采样端点必须在 shared vertex 处相接（现有
   `edgeSampleDiscontinuity` 检查）；否则 `sketch/profile-near-miss`。

### 6.2 conic 的开放与闭环

| 场景 | 行为 |
|---|---|
| 单 conic，无共享顶点 | 开放 wire；`extrusionEligible=false`；Region 消费者 `sketch/region-missing`/`sketch/profile-open`；这是 C13 已实现的开放 wire 切片 |
| conic + line/arc 等，端点共享 vertex ID | 允许闭环；按 §6.1 装配；conic 采样端点必须精确落在 solved vertex 位置 |
| conic 自身 start=end（同 vertex ID 或同坐标） | **拒绝**（`sketch/invalid-value`/`sketch/profile-degenerate`）；`sampleConic` 也要求 start≠end；不得自闭合 |
| conic 与其他曲线坐标接近但 ID 不同 | 开放 wire + `profile-near-miss`；不自动 weld |
| conic 采样退化（control 重合/共线/非有限） | 按 C13 失败语义 fail-closed；不产 Region |

- conic 采样策略（65 点，`CONIC_SAMPLE_SEGMENTS=64`）与 `extractorVersion`
  必须进入 output 缓存键/hash；采样算法变化必须改变 `extractorVersion`
  与 `outputHash`。
- 闭环 Region 的 outer/hole/嵌套/自交/签名规则沿用 ADR-MAP-15 §7 与
  `SKETCH-OUTPUT-REGION-DESIGN` §3.5/§4；本 ADR 不重定义。

### 6.3 提取实现建议

- 私有 extractor 从最终设计 + 最终 solve 结果构造
  `SketchProfileEdgeInput`（`sketch-ir.ts:5363-5374`），调用
  `assembleSketchProfileChains`（`:5517-5760`）与 `requestSolidSketchProfile`
  （`:6033-6108`）；不要另写闭环/嵌套/签名实现。
- edge token 的 `edgeId`/`entityId` 必须是最终稳定 ID；不得用下标/序号。
- RegionId 仍由 NamingService 在 output 写事务内分配/匹配；signature 只做
  matcher（ADR-MAP-22）；无 area/index/centroid 回退。
- output 失败/闭环失败不反转设计；下游 `sketch/output-unavailable`。

### 6.4 无伪 Region

- 开放 conic 不得生成“近似 Region”；`requestSolidSketchProfile` 对 open
  profile 默认 fail-closed。
- 不得用采样折线拼接成“看似闭合”的 Region 绕过共享顶点身份。
- 不得为通过下游门而伪造 `outputEligible`/`regionId`/signature。
- 失败码沿用 `sketch/profile-open`、`sketch/profile-near-miss`、
  `sketch/profile-degenerate`、`sketch/profile-self-intersect`、
  `sketch/profile-branching`、`sketch/profile-ambiguous-nesting`、
  `sketch/region-missing`、`sketch/region-ambiguous`、
  `sketch/region-signature-mismatch`、`sketch/output-unavailable`。

### 6.5 批准前保持 fail-closed（硬）

在本文获批且配对实现完成前：

1. `applySketchEdit` 的严格 parser 继续拒绝未知 op kind
   （`rpc-v2/invalid-sketch-edit-op`）；不得通过私有旁路写入 `sharedOwners`。
2. conic 只允许开放 wire；任何 conic 闭环 Region 请求必须返回
   `sketch/profile-open`/`sketch/output-unavailable` 等稳定失败，不得返回
   占位 Region。
3. UI/工具不得自动 weld、按显示容差闭合或“先创建再猜合并”。
4. 已有手写/导入的 `sharedOwners` v2 设计即使能被 shared parser 读取，也
   必须由私有能力门决定是否可编辑/求解；未实现前 fail-closed，不得假成功。
5. 下游特征/BOM/导出/装配/AI 对无有效 v2 output 的草图保持
   `sketch/output-unavailable`。

---

## 7. 与 S1 身份 / S2 history 的关系

> 本节 S1/S2 指 v2 平台广度任务：S1 身份生命周期产品接线（Region/Naming/迁移）、
> S2 history/ports/多输出/undo 组（`V2-ONLY-EXECUTION-PLAN-2026-12-08.md` §1 E 表）。
> 它们与 ADR-MAP-21 的 S-01..S-08 决策编号不是同一编号体系。

| 维度 | 规则 |
|---|---|
| **S1 身份** | survivor 保留原 `SketchVertexId`；source ID tombstone 且永不复用；不建 alias/merge 表（ADR-MAP-05 §2.1.1）；split 才分配新 ID；NamingService 仍是唯一 ID 权威；RegionId/Naming matcher 独立于 output cache |
| **S1 引用** | 设计内约束/尺寸绑定由 merge op 显式重写；跨 feature/文档的 `PersistentRef` 不静默改指，source ID 解析 fail-closed；是否 preflight 下游引用待 S1/Query 集成（§12 O-5） |
| **S2 history** | merge/split 是普通 `applySketchEdit` 有序批次；一次 EditTxn、一个 undo group、一个 CommandJournal 事件；无第二 high-water/第二 undo 状态机（ADR-MAP-21 D-21.4） |
| **stale-base** | `baseRevision`/`baseDesignHash`/`baseJournalSeq` 任一不匹配零写；undo 后旧 base 不复活 |
| **undo/redo** | undo 精确恢复 merge 前的 vertices/`sharedOwners`/`vertexIds`/绑定；redo 作为新事件重放；不得用“反向 merge 猜 ID”重建历史 |
| **冷开** | strict parse canonical `sharedOwners`；solved/output 缺失时不重解、不重建、不伪造；下游 fail-closed 直到显式生成 |
| **designHash** | merge/附着会改变 canonical design JSON → 新 designHash；旧单 owner 行逐字不变；IR lineage（若采用）不是设计事实、不进入 designHash |
| **journal payload** | 记录 opId/批次/结果 revision/designHash/seq；不逐事件存完整前后快照（沿用 ADR-MAP-21/ADR-MAP-09 规则） |
| **migration** | merge 是编辑而非迁移；加载/重建/迁移/冷开不得自动合并旧顶点；旧近似重合端点保持 open |

---

## 8. 不变量与失败矩阵

### 8.1 核心不变量

1. **0 silent retarget**：绑定按 `(entityId, vertexId, role)` 精确解析；禁止
   nearest-point/bbox/面积/显示容差重绑；merge 只按显式 source ID 重写。
2. **未合并/歧义 fail-closed**：未显式合并的共享/近重合端点保持 open；多个
   source/survivor 冲突、重复 `(entityId, role)`、同 entity 双 role、位置超差
   全部零写拒绝。
3. **无伪 Region**：只有按持久顶点身份闭环的链才产 Region；开放 wire、近重合、
   分支、自交、退化不产 Region；无 area/index 回退。
4. **旧数据只读/不迁移**：旧单 owner 设计 canonical JSON/designHash 不变；
   不自动 weld/迁移；旧 v1 文档仍走 legacy 只读。
5. **undo/冷开**：一次 merge/附着 = 一个 undo group；undo 精确恢复；冷开
   strict parse，不重解、不重建、不猜。
6. **单一设计事实**：solved/Region 只存在于派生 output；不写回
   `SketchDefinitionV2`/`Sketch.params`/native stream。

### 8.2 失败矩阵（Draft；码优先复用现有）

| # | 场景 | 期望 | 候选稳定码（优先现有） |
|---|---|---|---|
| F1 | merge source 未知/跨 sketch | 零写 | `sketch/missing-binding` |
| F2 | survivor 出现在 source 列表 / source 重复 | 零写 | `sketch/invalid-value`（reason `mergeSurvivorSourceConflict`） |
| F3 | 合并后 `(entityId, role)` 重复 / 同 entity 双 role | 零写 | `sketch/duplicate-id` / `sketch/invalid-value` |
| F4 | 同 entity 的 start/end 合并（含 conic 自闭合） | 零写 | `sketch/invalid-value`（reason `sameEntityVertexMerge`） |
| F5 | source/survivor nominal 超 `geometricClosureTolerance` | 零写 | `sketch/invalid-value`（reason `mergePositionMismatch`） |
| F6 | 约束/尺寸绑定仍引用 source（未重写） | 零写 | `sketch/missing-binding` / `sketch/stale-binding` |
| F7 | createEntity attachment target 不存在/role 不符 | 零写 | `sketch/missing-binding` / `sketch/stale-binding` |
| F8 | attachment geometry 点与 target nominal 超差 | 零写 | `sketch/invalid-value`（reason `vertexAttachmentPositionMismatch`） |
| F9 | 未知 op kind / 旧客户端提交 merge | 零写 | `rpc-v2/invalid-sketch-edit-op` |
| F10 | 共享 vertex 在 solved 结果重复行 | 结果失败、无 output | `sketch/duplicate-id` / `sketch/solve-envelope-invalid` |
| F11 | solved vertex 的 `entityId/role` 与 lineage owner 不符 | 结果失败、无 output | `sketch/solve-envelope-invalid` |
| F12 | 闭环缺失/构造排除/分支/自交/退化 | 无伪 Region | `sketch/profile-open` / `sketch/profile-branching` / `sketch/profile-self-intersect` / `sketch/profile-degenerate` |
| F13 | 近重合但 ID 不同 | 开放 wire + 诊断 | `sketch/profile-near-miss` |
| F14 | RegionId 缺失/重复/签名不符 | fail-closed | `sketch/region-missing` / `sketch/region-ambiguous` / `sketch/region-signature-mismatch` |
| F15 | 删除被约束/RegionRef 引用的实体/顶点 | 拒绝 | `sketch/entity-in-use` |
| F16 | base stale / undo 后旧 base | 零写 | `sketch/base-stale` |
| F17 | solver failed/over/unavailable | 设计零写；下游 output-unavailable | 既有 solve 码 / `sketch/solver-unavailable` / `sketch/output-unavailable` |
| F18 | 旧 build 读取含 `sharedOwners` 的新设计 | fail-closed，不 strip | 旧 parser unknown-key / `sketch/invalid-envelope` |
| F19 | `updateEntity` 试图移动 shared vertex 但未一致更新所有 owner | 零写 | `sketch/invalid-value`（reason `sharedVertexMoveRequiresExplicitOp`） |
| F20 | 删除 shared vertex 的 lineage root owner 且无显式转移 | 零写 | `sketch/invalid-value`（reason `lineageRootDeleteRequiresTransfer`） |

> 任何新增稳定码（如 merge 专用码）都必须先在 shared 契约 + 测试 + 中英文案 +
> CCB 中批准；上表括号内 reason 仅为评审建议，不是现有码。

---

## 9. 测试与证据矩阵

> 级别：**S** = shared 契约/单元（公开）；**P** = 私有 StandaloneDb/单元
> （仓外）；**T** = 真栈 e2e；**N** = 明确未执行。本文不运行任何测试；
> 下表中所有涉及本 ADR 的项当前均为 **N/计划**。

### 9.1 shared（公开）

| ID | 用例 | 断言 | 级别/状态 |
|---|---|---|---|
| S-01 | `sharedOwners` canonical round-trip（既有） | 排序/重复/空/未知 owner/role 失败；旧单 owner 逐字不变 | 已有基础；扩展 attachment/merge 终态 |
| S-02 | 四线矩形按 shared ID 闭环（既有） | 一个 loop、无 near-miss、签名稳定 | 已有基础；作为 C13 闭环回归 |
| S-03 | `createEntity.vertexAttachments` 解析 | 合法 target/draft target；重复 role/未知 target/位置超差拒绝 | N（新） |
| S-04 | `mergeVertices` 解析与终态 planner | source/survivor 规则、绑定重写、`sharedOwners`/`vertexIds` 终态 canonical | N（新） |
| S-05 | 同 entity 双 role/自闭合 conic 拒绝 | 零写；稳定码/reason | N（新） |
| S-06 | solved result 每 ID 一行 | 重复 ID 失败；lineage owner 一致；`sharedOwners` 不进入 output | N（新） |
| S-07 | Region 装配 shared vertex + conic 边 | 2-edge loop 闭环；近重合/分支/自交失败；开放 conic 无 Region | N（新） |
| S-08 | IR lineage（若采用方案 B） | `vertexLineage` 与 entity owners 一致；未知/缺失 fail-closed | N（备选） |

### 9.2 私有（StandaloneDb/单元；仓外，类别级）

| ID | 用例 | 断言 |
|---|---|---|
| P-01 | 同批 create line + conic + vertexAttachments | 一次 EditTxn；revision +1；idMap 完整；重读 strict parse；designHash 变化 |
| P-02 | mergeVertices 成功/失败/零写 | 成功重写 ownership/vertexIds/绑定；失败整批零写；无半合并 |
| P-03 | undo/redo | 一次 undo 精确恢复 merge 前全部行；redo 后一致；无第二 undo |
| P-04 | 冷开 | 重开 strict parse `sharedOwners`；solved/output 缺失时下游 fail-closed；不重解 |
| P-05 | 旧文档 | 旧单 owner 文档 round-trip/designHash 不变；不自动 merge |
| P-06 | dispatcher/solver conformance | shared vertex 一个变量；DOF/位置确定；不产重复 solved 行；lineage restamp 正确 |
| P-07 | profile/Region/output | conic+line 闭环产一个 Region；开放 conic 只产 wire；签名/RegionId 稳定；失败不产 output |
| P-08 | 下游门 | 无有效 output → `sketch/output-unavailable`；不得 legacy fallback |
| P-09 | 删除/引用保护 | 被约束/RegionRef 引用的实体/顶点删除拒绝；source ID tombstone 后引用 fail-closed |
| P-10 | 迁移/回滚 | 关闭 merge 写入口；含 sharedOwners 的设计保持可读；旧 build fail-closed；不删数据 |

### 9.3 真栈 e2e（规划）

| ID | 场景 | 断言 |
|---|---|---|
| T-01 | 4 线矩形 / conic+line 闭环（默认 off → 显式启用测试栈） | 创建/求解/输出/Region；下游 feature 消费 |
| T-02 | merge 两个端点后闭环 | Region 出现；一次 undo 恢复开放 wire；redo 恢复闭环 |
| T-03 | 失败/非法 merge/近重合 | 零写；无误导 Region；UI 诊断 |
| T-04 | 冷开/重启 | RegionId 稳定或按身份规则匹配；不重解；无 last-healthy 冒充 |
| T-05 | 旧客户端/旧 build | 含 sharedOwners 的新设计 fail-closed；不 strip/不降级 |

### 9.4 证据状态

- shared 既有测试（`sketch-v2.test.ts` sharedOwners/four-line、`sketch-ir.test.ts`
  四线矩形、conic sampler）是本 ADR 的**基础**，不是共享顶点/merge 实现证据。
- 私有 317 tests + native smoke 仅覆盖 C13 开放 wire；**没有**闭环 Region 证据。
- 本 ADR 未运行任何测试；T-01..T-05 全部 **NOT RUN**。
- 未获 accepted 前不得标 `F`；真栈/失败/undo/冷开证据必须随实现提交。

---

## 10. 迁移与回滚

### 10.1 迁移规则

| 文档状态 | 读 | 写 | 下游 |
|---|---|---|---|
| v1 legacy（paramsVersion 缺省/1） | legacy 只读快照 | 旧 writer 不得写 v2 | legacy 路径；不伪造 v2 output |
| v2 单 owner 设计 | strict parse；designHash 不变 | 可编辑；merge/attachment 仅在显式 op 时改变 ownership | 既有 output 门 |
| v2 含 sharedOwners 设计 | strict parse；canonical 校验 | 新 build 可编辑/merge；旧 build fail-closed | 有效 output 才可消费 |
| 接近重合但 ID 不同的端点 | open wire + `profile-near-miss` | **不自动合并**；需显式 merge | 不产 Region，直到显式闭环 |
| merge 后设计 | 新 revision/designHash | 可继续编辑 | 旧 output 不当前；显式重建前 `sketch/output-unavailable` |

- **不自动迁移、不自动 merge**：加载/重建/迁移/冷开不得把近似重合端点合并；
  不得新建 alias/merge 表。
- 旧单 owner 行的 canonical JSON/designHash 逐字不变；只有显式 merge/attachment
  才写 `sharedOwners`。
- 新迁移/编辑只写 canonical `lbid_`；v1 旧 ID 只进入 legacy 映射，不进入 v2
  身份（ADR-MAP-21 D-21.8）。
- 不新增 `paramsVersion` 3；共享顶点是 v2 内 additive 能力，旧客户端必须
  fail-closed（不得 strip）。

### 10.2 回滚

| 场景 | 回滚 |
|---|---|
| merge/attachment 默认 off | 取消注册工具/关闭 op 入口；不产生产品行为 |
| 已产生 sharedOwners 设计 | 新 build 仍可读/求值/输出（若能力完整）；回退到旧 build 时 parser 必须 fail-closed，不得 strip/降级；下游 `sketch/output-unavailable` |
| merge 实现缺陷 | 关闭 merge 写入口；保留已写设计只读；不自动反向 merge；用户可用 undo/显式编辑恢复；不得删数据 |
| Region/output 缺陷 | 停 output producer；旧 output 不作当前；显式重建；RegionId matcher/lineage 保留（ADR-MAP-22） |
| 契约 freeze | 版本、manifest、bundle 同批回滚；不得单改 hash；旧客户端 fail-closed |
| 私有 solver | 关闭 solver flag；设计保留；下游继续 `sketch/output-unavailable`；不得 legacy solved 坐标冒充 |

- 回滚**不得**：删除 v2 设计、把 sharedOwners 展开为单 owner 后宣称等价、把
  v2 展开回旧 int/area/index、用 legacy `Sketch.params` 兜底 Region。
- 回滚后 conic 闭环 Region 保持 fail-closed，直到重新满足批准/证据门。

---

## 11. CCB / 版本列车 / 启用门

### 11.1 契约变更清单（未来实现 PR；本 ADR 不改）

1. `SketchEditOpV2` additive：`createEntity.vertexAttachments`、`mergeVertices`；
2. `SKETCH_EDIT_OP_KEYS`/cap 常量与严格 validator；
3. `SketchEditErrorCode`（如需新增码）与 i18n；
4. `interfaceVersion` additive minor bump（建议 1.90.0；CCB 决定是否与其它
   1.90.0 项同列车）；
5. `contract-freeze.json`、`modeling-contract-freeze.json`、
   `rpc-validator-freeze.json`、`docs/contracts/contract-bundle.json` 同批更新；
6. 若采用 IR 方案 B：`sketch-ir.ts` IR keys/版本、modeling freeze、worker
   parser 与配对部署；
7. 文档：`INTERFACE-FREEZE-MATRIX.md`、能力账本/Parity（仅实现/证据变化时）、
   `docs/README.md` 索引（实现 PR 同批）。

### 11.2 版本列车与发布

- shared → backend → web 同批发布；私有 MS 产物与 shared 版本对齐；不得单改
  manifest/hash 掩盖未配对变更。
- 默认 off：capability gated/工具不注册/后端 flag 默认关；不得提供用户可绕过
  的第二开关。
- 启用（产品）需：ADR 批准 + CCB + 真栈 e2e/失败/undo/冷开证据 + release
  owner；本 ADR 不构成 release/启用授权。

### 11.3 CCB 需决定

1. op 名称/字段名（`vertexAttachments`/`mergeVertices`）与 cap 数值；
2. merge 是否与 create-time attachment 同批交付，还是分两阶段；
3. lineage 方案 A（服务端 restamp）还是 B（IR additive）；
4. 新稳定码集合与 reason 命名；
5. 版本列车（1.90.0）与是否与其它 1.90.0 项同批（Q-7 按 ADR-MAP-17 的
   1.89.0 列车，不在本项内）；
6. split 是否进入 Phase 1（本 ADR 建议后置）。

---

## 12. 开放问题（需 Owner/ARB/CCB）

| ID | 问题 | 建议 |
|---|---|---|
| O-1 | op 命名/形状：`vertexAttachments` vs `vertexBindings`；merge 是否接受 draft target | 命名不冻结；merge 仅稳定 ID（同批用 attachment） |
| O-2 | create-time attachment 与 merge 是否同批交付 | 同批契约、可分阶段实现；默认 off |
| O-3 | 位置一致性的精确规则：用 nominal 还是 solved 位置；是否允许显式移动 | Phase 1 用 nominal + `geometricClosureTolerance`；不允许隐式移动 |
| O-4 | draft vertex 的 idMap key 规则（同一 entity 多顶点如何回传） | 需在契约评审中冻结；当前 `idMap.kind:"vertex"` 已预留但语义未定 |
| O-5 | source ID tombstone 后跨 feature `PersistentRef` 的 preflight/重选 | 先 fail-closed；S1/Query 集成后补 preflight |
| O-6 | split 的 ID/Region/下游语义 | 后置；另立补充 ADR |
| O-7 | lineage 方案 A/B 的最终选择；若 B，IR 版本策略 | 推荐 A；B 需 CCB |
| O-8 | conic 单边自闭合是否永远禁止，还是未来允许（需 live/规格） | 本切片禁止；保持 `closedByKind:false` |
| O-9 | Region split/merge 后 RegionId 的匹配规则是否沿用 ADR-MAP-22 | 沿用；不新增 tie-break |
| O-10 | Onshape live 的 merge/join 交互证据（选择顺序、预览、冲突文案） | 需 SK 证据；未采前只做确定性最小实现 |
| O-11 | 可见 UI/工具与 HITL：merge 是否需预览→确认 | merge 可撤销；破坏性场景按 P0-10 走 HITL |
| O-12 | 性能/上限：大 loop/大量 source 的 batch 上限 | CCB 定数值；不得无界 |
| O-13 | 共享顶点移动/拖拽语义（改一个 owner 端点 vs 移动整个 shared vertex） | Phase 1 未定义前 fail-closed；后续以显式顶点移动/拖拽 op 或一致批次定义 |
| O-14 | 删除 lineage root owner 时的 root 转移规则（显式 op vs 既有 owner 确定性接任） | 需 Owner/ARB 决定；未决前拒绝，不静默改 lineage |

---

## 13. 不宣称

- 本文不是 AIRR/ADR 批准、不是 Owner/ARB/CCB 签字、不是接口/schema 冻结、
  **不是实现授权**、不是发布或 Gate 证据。
- 不宣称 shared-vertex/merge/split/lineage 已实现；不宣称 conic 闭环 Region
  已实现、已启用或已 full/1:1。
- 不宣称 `applySketchEdit` 已支持新 op；不宣称 IR 已含 lineage；不宣称
  输出/Region 生产者、RegionId 分配、下游门或真栈 e2e 已接线。
- 不宣称旧文档已迁移、已自动合并或已可回退到旧 build；旧 v1 仍只读。
- 不宣称 Slot/Text/Relations/Intersection/Quadrant、G2/G3、TrueForm/ACIS/
  STEP/healing/OCCT/GPL/libslvs 解锁；许可项保持 blocked。
- 不宣称 W0 accepted、AT 通过、Gate/Stage/release 变化；
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**
- 私有 MS 事实仅为类别级引用，公开仓不可独立验证；不以私有符号/未提交证据
  替代评审与测试。

---

## 附录 A：公共证据索引（本文引用）

| 文件 | 关键行/章节 | 用途 |
|---|---|---|
| `luban-cad/packages/shared/src/modeling/sketch-ir.ts` | `:392-403` roles；`:435-472` sharedOwners；`:481-510` owner helpers；`:691-697` conic geometry；`:698-710` solved vertex；`:733-739` entity.vertexIds；`:780-795` kind info；`:1794-1849` key 白名单；`:3314-3415` sharedOwners parser；`:3540-3623` v1 dual-read；`:3765-3776` SketchDefinitionV2；`:4295-4426` v2 parser/双向校验；`:5210-5243` closure；`:5363-5374` profile edge；`:5517-5760` assembly；`:6033-6108` solid profile；`:7071-7101` solved validator；`:7529-7586` output shapes；`:7714-7906` output create/validate；`:7938-7961` region selection；`:7969-8042` IR；`:8072-8083`/`:8341-8356` IR owners | 设计/solve/output/Region/IR 事实 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | `:1635-1639` idMap；`:1695-1706` binding refs；`:1728-1769` op union；`:1786-1801` error codes；`:1836-1837` interfaceVersion | RPC 契约缺口 |
| `luban-cad/packages/shared/src/rpc/v2-fields.ts` | `:594-617` caps/writable kinds；`:628-645` op keys；`:909-948` create geometry；`:1161-1171` unknown op | 严格 parser 事实 |
| `luban-cad/packages/shared/src/sketch/conic.ts` | `:37-40` default/segments；`:112-197` sampler | conic 确定性/退化 |
| `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md` | §2.1.1、§2.3、§2.4 | 共享顶点/solver/Region 方向 |
| `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md` | §3.6、§7 | 共享顶点实现规则/profile |
| `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md` | D-21.3/D-21.6/D-21.13 | applySketchEdit/共享顶点 |
| `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md` | §2.4、§3 | Region 身份/output record |
| `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md` | §2.6、§3.5、§4 | solvedHash/Region 语义 |
| `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` | §3.3、§8.3、§8.4 | C13 现状/私有审计 |
| `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md` | §1 C 表（V2-C03） | 任务来源 |

## 附录 B：候选稳定码（Draft，未批准）

> 仅用于评审；实现前必须确认是否复用现有码。现有 shared 码集见
> `ADR-MAP-15` 附录 A 与 `sketch-ir.ts` diagnostic 闭集。下列名称不是现有契约：

- `sketch/merge-invalid`（merge source/survivor 结构错误）
- `sketch/merge-ownership-conflict`（`(entityId, role)` 冲突）
- `sketch/merge-position-mismatch`（位置超差）
- `sketch/vertex-attachment-invalid`（attachment target/role/位置错误）

优先方案：复用 `sketch/invalid-value`/`sketch/missing-binding`/
`sketch/stale-binding`/`sketch/duplicate-id` + 结构化 `reason`，把新增码降到
最少；任何新增码必须有契约测试、中英文案与版本列车。

## 附录 C：未来实现落点（非本 ADR 改动）

| 层 | 未来落点（类别级） |
|---|---|
| shared 契约 | `LubanFeatureRpcInterface.ts` op union；`v2-fields.ts` parser/caps；`sketch-ir.ts`（仅方案 B IR lineage） |
| 私有 design edit | 批次 planner：attachment/merge 终态、绑定重写、Naming tombstone、一个 EditTxn、失败零写 |
| 私有 solver | dispatcher/worker：shared vertex 一个变量、每 ID 一行、lineage restamp（方案 A） |
| 私有 profile/output | 由最终设计 + solve 构造 shared profile edges；conic 采样；Region/output 第二事务 |
| web/viewer | merge 工具/选择/预览/诊断；默认 off；不自动 weld |
| 文档 | 本 ADR 状态回写、`INTERFACE-FREEZE-MATRIX.md`、能力账本、`docs/README.md` |

---

**评审提示**：本文解决的是 C13 闭环 Region 的前置契约缺口；它不改变 C13
开放 wire 已有实现，也不把 conic 闭环 Region 从 fail-closed 翻转为成功。
批准前请保持默认 off 与 fail-closed，不要以 UI/文档口径提前宣称能力。

---

## 附录 D：2026-12-09 test-only spike 结果（不改变 Draft 状态）

- **Edit op 终态可行**：现有 schema 已能表达 attach + merge 的终态；本地
  planner 通过共享 parser 接受 attach/merge 结果、重写 binding/tombstone、
  zero new idMap；失败零写。spike 修正 F3：parser-valid design 中重复
  `(entityId, role)` 基本不可达，同实体双角色 F4 为实际可达冲突。
- **Closed Region assembler 可行**：共享 `assembleSketchProfileChains` +
  `requestSolidSketchProfile` 已能处理 conic+line 闭环、嵌套/不相交、near-miss
  fail-closed；生产差距是临时 conic ban + 上游 lineage，不是 assembler。
- **Solved lineage 精确缺陷**：shared-vertex IR 在 legacy mapping 抛 raw
  collision；本地每唯一 vertex 一个 point 后仍产出 5 行/3 ID 被
  `sketch/duplicate-id` 拒；服务端 restamp 可过 shared envelope/output coverage，
  但 port 的 last-wins/exact `(entityId, role)` 校验仍拒绝合法 restamp。
  最小修复：dispatcher 唯一 vertex 分配 + dedupe、port owner-set 语义、
  persistence restamp；option A 无需 IR schema 变更。
- 额外生产缺口：shared-aware delete co-owner rewrite；shared vertex update
  必须 fail-closed 或走显式 vertex-move op。
- 验证：spike **43/43**，合并回归 **186/186**，tsc/eslint PASS；生产仍
  fail-closed。证据：
  `C13-CLOSED-REGION-SHARED-VERTEX-SPIKE-EVIDENCE-2026-12-09.md`。
- **仍为 Draft**；op/schema/版本/CCB/真栈/native/产品启用均未做。

## 附录 E：2026-12-09 default-off 生产切片（不改变 Draft 状态）

- Shared additive `createEntity.vertexAttachments` + `mergeVertices` 已实现严格
  parser/caps/稳定码；无 design schema/paramsVersion/IR 变更。
- 私有 planner/merge/tombstone/binding rewrite、shared-aware delete/update
  fail-closed、solver 每唯一 vertex 一 point/一行、port owner-set、persistence
  lineage restamp、extractor v3、`SKETCH_V2_SHARED_VERTEX_REGIONS` 默认 off
  的 closed conic+line Region gate 已实现。
- 验证：shared 1877、关键私有 151、web 3660 PASS；生产默认仍 fail-closed。
- **2026-12-09 版本列车已在工作树闭合**：`interfaceVersion` **1.90.0**、
  `contract-freeze`/`rpc-validator-freeze`/capability ledger/bundle 按生成器
  重生成；`--mode ci` PASS、`--mode release` 仍 FAIL（dirty）；CCB 未签字/未发布。
- **未闭合**：conic/fitSpline 包根导出独立 freeze（D2）、root transfer/split、
  cross-feature PersistentRef、shared-vertex drag、真栈/native/undo/冷开、
  UI/tool/capability、CCB/发布。
- 证据：`C13-REGION-SHARED-VERTEX-IMPLEMENTATION-EVIDENCE-2026-12-09.md`。
- **本 ADR 仍 Draft**；不得以本切片宣称 Region/共享顶点已产品启用或 C13 完成。
