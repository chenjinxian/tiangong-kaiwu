# AIRR — S4c-1 `updateEntity.entityClass` shared additive 切片

> **状态：Owner 2026-12-13 授权实现（shared 契约/parser/测试 + web E1 纯规划器 +
> 私有配对 backend default-off 已实现/已提交；未产品启用/未接线）；不是 CCB/ARB
> 独立会签，不是接口冻结，不是产品 E2/E3 证据，不是发布，不是能力升级。**
> 对应 CCB 条目 [`CCB-20261213-002`](./CONTRACT-CHANGE-BOARD.md)；决策依据
> [`S4C-DECISION-PACKET-2026-12-13.md`](./S4C-DECISION-PACKET-2026-12-13.md)
> D-S4C-01/02/03/04 与 [`OWNER-AUTHORIZATION-2026-12-13.md`](./OWNER-AUTHORIZATION-2026-12-13.md) §1/§4。
> Gate：`SKETCH_V2_ENTITY_CLASS` **default off**（后端建议名，名称/值仍待 CCB 定）。
> 本切片已完成契约基座、web E1 纯规划器与私有配对 backend default-off 消费；
> web 工具/产品接线与真栈 E2/E3 证据均未实现。`sketchConstruction` 未启用、
> 未注册/修改工具、未改能力账本、无能力/E2 声明。

- 日期：2026-12-13
- Owner：chenjinxian（2026-12-14 CCB/ARB 签署，X-43 单人项目；QA/Legal 不在内）
- 关联需求：S4c-1 构造切换（`AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md` §3；`AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md` D-S4A-01）
- 预计影响仓：`luban-cad/packages/shared`（已实现 1.94）；私有 `luban-backend`（配对 default-off 已实现，提交 `e940b5d`）；`luban-cad/apps/web`（E1 纯规划器已实现，default-off/未接线；工具/产品接线未实现）
- 是否需要 ADR：**否**——既有 `updateEntity` op 的 additive optional 字段，不新增
  RPC 方法/schema/迁移/native/渲染管线；语义边界由 S4c 决策包冻结为切片约束。
  若后续选择 annotation 类转换或 geometry 改为可选，另立 ADR/CCB。

---

## 1. 目标与验收

- 用户问题：v2 草图实体一旦创建，无法把 `normal` 曲线切换为 `construction`
  或反向切换，除非 delete+recreate；后者破坏实体/顶点/约束身份。S4a 单直线 Slot
  因此只能接受 construction 源线（D-S4A-01）。
- 本切片目标：在既有 `SketchEditOpV2.updateEntity` 上增加 optional
  `entityClass`，提供最小 additive 契约与 shared 严格 parser，使配对 backend
  可以在同一 op/同一批次内显式执行 class 切换。
- 可观察验收标准（本切片）：
  1. 类型：`updateEntity.entityClass?: SketchEditableEntityClass`
     （`Extract<SketchEntityClass, "normal" | "construction">`；编译期即排除
     annotation/reference）；缺省=不变；`geometry` 仍必填。
  2. Parser：`normal`/`construction` 接受；缺省接受且不合成默认值；`reference`/
     `annotation`/未知值/非字符串/`null` 拒绝，稳定码
     `rpc-v2/invalid-sketch-edit-op`，路径精确到 `entityClass`。
  3. 严格未知 key 行为不变；`geometry` 缺失仍 fail-closed。
  4. 版本：`LubanFeatureRpcInterface.interfaceVersion` 1.93.0 → **1.94.0**。
  5. 失败零写形态不变：请求 parser 失败不产出 sanitized value；结果失败信封仍
     不带 `sketchRevision`/`idMap`。
  6. 不新增 RPC 方法；legacy 方法/旧 op 载荷逐字兼容。
- 非目标（明确不做）：
  - 不实现私有 backend dispatcher/solver/profile/output 重算；不接 web 工具、
    不启用 `sketchConstruction`、不改能力账本；web 仅提供 E1 纯规划器与
    `updateEntity.entityClass` additive 透传（default-off/未接线）；
  - 不允许 `annotation`（text/image 域，归 S4e）或 `reference`（非持久 class）；
  - 不把 `geometry` 改为可选；不新增 `updateEntityClass` op；
  - 不改 kind 白名单（ellipse/ellipticalArc/bezier/polyline 仍不可写）；
  - 不产生 `idMap` 条目；不迁移/不回填旧文档；
  - 不宣称 `sketchConstruction` 能力升级或 Onshape 1:1。
- Onshape/live/参考证据：**未采集**（SK-C08/C09/C17/SK-E04 与本项无直接关系；
  构造切换 live 证据仍为 `not-collected`）。本切片是契约基座，不据联想宣称行为。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | RpcInterface 版本/握手 | `RpcInterface.isVersionCompatible` | 上游 | 复用，无修改 |
| luban-cad/packages/editor | 草图工具基座 | v1 `SketchCreateTool` 构造模式（产品不调用 v1 写路径） | vendored editor | 不适用（v2 契约切片） |
| luban-cad/packages/viewer | 工具注册/连接 | 既有 RPC client | — | 不适用（未接线） |
| luban-cad/packages/shared | `SketchEditOpV2`/严格 parser/版本 | `v2-fields.ts`、`LubanFeatureRpcInterface.ts` | 1.94.0 工作树 | **扩展（additive）** |
| 私有 `luban-backend`/modeling-server | dispatcher/设计写入/solver/output | 既有 `applySketchEdit` 事务与 v2 gates | 仓外 | **配对扩展（default-off 已实现；真栈未执行）** |
| 私有 `luban-backend`/webhook-agent | — | — | — | 不适用 |
| imodel-native | — | — | — | 不适用（无 native/ABI 变更） |
| imodelhub-services | — | — | — | 不适用 |
| 官方 clients/BisSchemas | — | — | — | 不适用（无 schema 变更） |
| DanQing/参考项目 | — | — | — | 不适用（无渲染变更） |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策（复用/扩展/fork/新建） | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 显式 class 切换 | 既有 `updateEntity` op | op 已有 entityId+geometry；缺 class | **扩展**：增 optional `entityClass` | 避免新 op/新写管道；同批同事务；旧客户端不受影响 | 无变化 |
| 严格枚举校验 | `createEntity` 的 entityClass 校验模式 | 相同稳定码/own-data 风格 | **复用风格**，运行时允许集收窄为 normal/construction | annotation 属 text/image 域；reference 非持久 class | 无变化 |
| 几何事实 | `SketchEntityGeometry` + `parseEditGeometry` | 完整 | 复用 | 不引入第二套几何 DTO | 无变化 |
| 版本/冻结 | `contract-freeze`/`rpc-validator-freeze`/manifest/ledger | 完整 | 复用工具 `--update` | 不手改 hash | 无变化 |
| 后端门控 | 既有 v2 gates 模式 | `SKETCH_V2_*` 系列 | **新增建议** `SKETCH_V2_ENTITY_CLASS=off` | 默认 off，fail-closed，零写 | 无变化 |

规则：优先复用；本切片不新建第二套建模/选择/undo/求解管道。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 1.93.0→**1.94.0**；`updateEntity.entityClass?`；parser/keys | 无 | 无新方法；导出面 additive | build/单测/冻结/manifest/ledger | shared→backend→web 同批（未开始） |
| 私有 backend | 消费 optional 字段；gate `SKETCH_V2_ENTITY_CLASS` | 无 schema 迁移；`params` 内 class 值变更 | dispatcher 读取 strict sanitized op | default-off 单元/契约已过（69 tests）；真栈 E2 未执行 | 配对必填 |
| web | E1 纯规划器已实现：`planSketchV2EntityClass` + builder/edit-plan additive 透传（default-off/未接线；`sketchConstruction` 未启用） | 无 | 无 | 规划器/editor 单测 + part-studio 全量单测（已执行）；工具/产品 E3（未执行） | consumer 后合 |
| viewer/editor | 无 | 无 | 无 | — | — |
| itwinjs-core | 无修改 | 无 | 无 | — | — |
| imodel-native | 无 | 无 | 无 | — | — |
| Hub/webhook-agent | 无 | 无 | 无 | — | — |

- 版本兼容矩阵：**1.93 backend 不能服务 1.94 web**；**1.94 backend 可服务
  1.93 web**（旧载荷缺省 `entityClass` 逐字兼容）。R2 应用层精确门仍未实现。
- 配对 PR：shared（本切片）→ 私有 backend（dispatcher/solver/output，gated）→
  web（构造切换规划器）。consumer 不得先合未发布契约。
- 发布顺序：shared → backend → web；本切片 **未提交/未发布/未启用**。

### 4.1 私有 backend dispatcher/solver 消费计划（default-off 已实现）

1. **解析**：backend 必须先调用 shared 严格 parser（`parseSketchEditRequestV2`
   或其等价入口），不得自行宽松解析；未知/`reference`/`annotation`/非字符串值在
   任何事务/ID 分配/写之前拒收（零写）。
2. **gate**：`SKETCH_V2_ENTITY_CLASS=off`（默认）时，任何携带 `entityClass` 的
   op 稳定拒收（建议 `sketch/entity-class-disabled` 或复用既有稳定码，最终由 CCB
   定），不得静默 strip 后当普通几何更新执行。非法 gate 值 fail-closed。
3. **语义校验**（gate on）：目标实体必须存在且 kind 在可写白名单；`origin ∈
   {user, constructor}`；无 `externalRefId`；非 relation-owned；仅切 class 时
   回传的 `geometry` 必须与当前 nominal 在 `geometricClosureTolerance` 内一致，
   服务端不得为通过校验而移动几何；`entity/vertex/constraint ID` 与 lineage 不变。
4. **事务/undo**：与同批其它 op 共用一个 `EditTxn`；全有或全无；一次用户命令一次
   undo；失败返回 `opIndex`/`opId`，revision/designHash/journalSeq 不前进。
5. **solver/output**：class 切换不改变 DOF/约束方程；按 D-S4C-02 保守方案 A，在同一
   逻辑操作内重算 profile/region/output，并回传 S4f `outputState`；无法重算时整批
   零写。`SKETCH_V2_FEATURE_CONSUME` 对 unavailable/stale 输出继续 fail-closed。
6. **idMap/审计**：不产生 `idMap` 条目；class 变更计入 revision/designHash/
   journal 与既有审计；不新增第二写 RPC、不回落 v1 `insertSketch/updateSketch`。
7. **证据**：backend 需补 dispatcher 单元、gate/零写负例、隔离真栈 E2、产品 E3；
   本 shared 切片不提供这些证据。

---

## 5. 数据/事务/安全

- 数据事实源：草图 `params`（entities/constraints/plane）；class 是实体持久字段，
  不是 native geometry stream；无第二事实源。
- schema/params 变化与迁移：**无 schema 变更**、无版本化迁移、无回填；class 值在
  既有枚举内变化。
- 旧数据 fixture：旧 1.93 载荷（无 `entityClass`）由单测覆盖，逐字接受且原样往返。
- 事务边界：契约层不写数据；配对 backend 必须用一次 `applySketchEdit`/`EditTxn`。
- Undo/redo：可撤销（同一事务）；无不可逆操作，无 HITL 例外。
- 写租约/权限/限流：沿用既有 `applySketchEdit` 写租约/ACL/限流；本切片不新增入口。
- 密钥/日志/审计：无密钥；无私有路径/native 证据进入公开仓；不新增日志面。

---

## 6. 性能与渲染

- 性能预算：无新增 RPC/渲染路径；parser 仅一次字符串比较，无规模影响。
- 大模型/规模测试：不适用（无批量放大；op cap 沿用既有批次上限）。
- 渲染路径：无变化；不新增装饰件/shader。
- 视觉基线：不适用（本切片无 UI）。

---

## 7. 测试证据

- 单元（shared，已执行）：`shared build` PASS；`tsc -p tsconfig.test.json` PASS；
  shared 全量 **74 files/2608 tests PASS**；定向 6 个 RPC 测试文件 **302 tests
  PASS**（含本切片新增正/负例）。
- 契约/冻结（已执行）：`check-contract-freeze`/`check-rpc-validator-freeze`/
  `check-modeling-freeze`/`check-v1-freeze` PASS（manifest 已 `--update`）；
  `generate-feature-manifest --check` PASS；`verify-capability-ledger` PASS；
  `verify-feature-platform-consistency` PASS。
- Web E1（已执行，2026-12-13）：`updateEntity.entityClass` builder/edit-plan
  additive 透传（缺省不合成默认值；固定 batchId 的 present/absent 请求 JSON
  逐字节钉死）；新纯规划器 `sketch-v2-entity-class-plan.ts`（显式 target
  normal/construction；决策包 origin ∈ {user, constructor}；曲线白名单
  line/circle/arc/fitSpline，point 明确排除；external/projected/imported/
  relation/annotation、重复/空选择/缺失实体/已目标 class/批次上限/malformed
  全部 zero-write）。定向 **3 files/83 tests PASS**；trim/extend/split/transform
  回归 **3 files/119 tests PASS**；part-studio 全量 **219 files/4653 tests PASS**；
  `tsc --noEmit` PASS；定向 eslint PASS。规划器 default-off/未接线，不注册/修改
  工具、不启用 `sketchConstruction`、不改能力账本；**无真栈 E2/E3（未执行）**。
- StandaloneDb 集成：未执行（本切片无 backend/schema 变更）。
- 真栈 e2e：**未执行**（无 backend 消费）。
- 视觉/性能：未执行（不适用）。
- 失败注入/负路径：`reference`/`annotation`/未知/`null`/非字符串、缺失
  `geometry` 均有单测；拒绝值精确失败在 `.entityClass` 且不产出 sanitized
  request/success DTO；类型级断言 `SketchEditableEntityClass = "normal" |
  "construction"`。失败结果信封无 revision/idMap 由既有通用 result 测试覆盖
  （本切片不加响应字段）。
- known-red：`check-contract-bundle --mode ci` **预期 FAIL**——bundle/OpenAPI 仍为
  1.93.0；须在本分支 commit 后从 clean tree 重生成（同 1.93 流程），不得在 dirty
  tree 生成或手写 hash。

---

## 8. 回滚与发布

- 回滚方式：移除 `entityClass` 字段/白名单/parser/测试，版本回落 1.93.0，冻结
  manifest/manifest/ledger 同批 `--update`；无数据迁移、无用户路径影响（未启用）。
- 数据迁移回滚：不适用（无迁移/无回填）。
- 产物/镜像 provenance：本切片不产出镜像/发布产物。
- 兼容窗口：1.94 backend 可服务 1.93 web；1.93 backend 不能服务 1.94 web。
- 发布门：配对 backend 消费 + gate 默认 off + 真栈 E2/E3 + 独立 CCB/ARB + QA
  签收全部完成前不得发布或宣称产品可用。

---

## 9. 评审结论

- 复用矩阵完成：是（§2/§3）。
- 跨仓影响明确：是（§4；私有 dispatcher/solver/output 计划与证据缺口已列）。
- P0 例外已登记：不需要（未见 P0 例外；gate default off）。
- ADR：不需要（additive optional 字段，无新方法/schema/native/迁移）。
- Owner 签字：chenjinxian — 2026-12-13 **授权实现（shared 契约 + web E1 纯规划器；
  default-off/未接线）**。
- CCB/ARB：`CCB-20261213-002` **signed 2026-12-14**（X-43 单人项目；QA/Legal 不在内）。
- 结论：**Owner 授权下实现 shared 契约切片与 web E1 纯规划器；不是接口冻结/发布/
  能力升级/E2 证据**。

---

## 10. 不宣称

- 不宣称 S4c 完成、`entityClass` 已产品可写、构造切换能力 `supported/full`。
- 不宣称 backend dispatcher/solver/output 已消费、web 工具已接线或
  `sketchConstruction` 已启用、真栈 E2/E3 已执行；web E1 纯规划器
  （default-off/未接线）不是产品能力，也不是 E2/E3 证据。
- 不宣称接口已冻结、CCB/ARB/QA/Legal 已签、发布已发生或 Onshape 1:1。
- 不包含私有源码、私有路径、native 证据、密钥或客户数据；未执行项一律写“未执行”。

---

## 11. 参考

- [S4c 决策包](./S4C-DECISION-PACKET-2026-12-13.md)（D-S4C-01/02/03/04）
- [Owner 授权 2026-12-13](./OWNER-AUTHORIZATION-2026-12-13.md) §1/§4
- [AIRR S4 v2 补齐计划](./AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md) §3
- [S4a Web 规划器 AIRR](./AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md)（D-S4A-01）
- [契约变更板](./CONTRACT-CHANGE-BOARD.md) `CCB-20261213-002`
- [接口冻结矩阵](./INTERFACE-FREEZE-MATRIX.md)
- 代码（shared）：`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、
  `src/rpc/v2-fields.ts`、`src/modeling/sketch-ir.ts`
- 代码（web E1，default-off/未接线）：
  `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-entity-class-plan.ts`、
  `internal/sketch-v2-edit-plan.ts`、`internal/sketch-v2-editor.ts`
