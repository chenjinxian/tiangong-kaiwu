# AIRR — AG1 持久身份与命名服务（Owner approved 2026-12-06）

- 标题：AG1 持久身份与命名服务（sketch entity/vertex/region、topology、body/part/output/feature refs）
- 日期：2026-12-06
- Owner：chenjinxian（审批状态：**Approved 2026-12-06（owner-acting，非独立 ARB/Security/Legal）**）
- 关联 Issue/需求：AG1 / WP-02 / WP-02A / WP-03 / WP-04 / WP-05；MAP-I2 / MAP-I5 / MAP-I20 / MAP-I24
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、`luban-cad/packages/viewer`、
  私有 `luban-backend/modeling-server`（仓外，类别级）；`editor` / `itwinjs-core` / `imodel-native`
  预期不改
- 是否需要 ADR：**是**。ADR-MAP-03（Owner 2026-12-05 批准）已冻结身份/引用契约方向；
  本 AIRR 只评审**实现就绪性**。实现涉及 BIS/EC schema 新增、RPC/DTO 扩展、旧文档迁移与
  resolver/preflight，仍需实现级 ADR（或经 Owner 批准的 ADR-MAP-03 实现附录）与私有仓评审。

> 状态：**Owner approved 2026-12-06**（签字人 chenjinxian；scope 为本 AIRR §1/§9
> 范围；非附条件批准，见 `AG1-OWNER-DECISION-PACKET-2026-12-06.md` OD-02）。
> 实现授权在 scope 内有效，但仍受实现级 ADR/schema/迁移评审、私有仓评审、
> X-11 处置与 paired release 等实施门约束。
> **不等于独立 ARB/Security/Legal 意见；不等于格式冻结；不等于实现完成；
> 不等于 release；不改变 G0 NO-GO、G1 formal 0/15、Stage 1 未启动。**
> §9.1 开放问题与红队条件保留，转**实施待解项**，不因批准关闭。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

草图实体/约束是 per-sketch 局部整数 ID（前端 `max(id)+1`，删除最高 ID 可复用），region 是
按面积降序的数组下标；`LubanTopologyId` 只有 `{nodeId,entityId}`；`BodyRef.bodyKey` 是 body
元素 ECInstanceId；`FeatureTreeEntry.stableId` 只覆盖 feature。W4 已复现 **11 类静默改指**
（ADR-MAP-03 §1；ADR-G2-07 §1/§5）。继续新增特征会把“看起来成功但模型错了”扩大为系统性问题。

目标：为草图实体/子实体/曲线/约束/region、拓扑、body/part/output/feature 实例建立**统一、
文档作用域、不透明、永不复用**的持久命名服务；签名只做 matcher；所有下游引用在新写入中
使用持久引用，解析结果全部 fail-closed。契约方向见 ADR-MAP-03 §2.1–§2.8。

### 1.2 可观察验收

| # | 验收 |
|---|---|
| N1 | 新写入的 RegionRef/TopologyRef/OutputRef/BodyRef/PartRef/FeatureInstanceRef 在 rebuild、冷开、undo 后解析到同一目标，或返回 structured `stale/ambiguous/unsupported`；**0 silent retarget** |
| N2 | split/merge 只按显式 lineage 解析；单一引用遇到多后继 → `ambiguous`，不得选最大/最近/第一个 |
| N3 | 删除后 ID 不复用；旧引用保持 `stale`；undo 恢复原 ID 与原目标 |
| N4 | copy/mirror/fork/import 重生成 ID 并给出 `sourceId→newId` 映射；re-import 驱动稳定 remap，不得靠签名猜测 |
| N5 | in-place/版本 restore 保留 ID 与 tombstone；restore-as-copy 等同 copy/fork 重生成 ID；跨文档引用不得 head fallback |
| N6 | `BodyId`/`PartId`/`OutputRef`/`FeatureInstanceId`/`OccurrencePath` 生命周期正确；`PartRef` ≠ `BodyRef`；composite part 有独立 PartId；mate connector 是 `OutputRef + BodyId + owner/attachTo lineage` |
| N7 | 旧文档（局部 int / area index / 裸 `{nodeId,entityId}` / ECInstanceId）只读 dual-read；唯一映射才迁移，否则 `legacy-unresolved` + 重选，不静默重选 |
| N8 | preflight 失败零写入；引用解析失败不得消费 stale/faulted 几何到 BOM/导出/装配/AI |

**当前证据边界**：ADR-MAP-03 §1 引用 W4 11 类风险；ADR-G2-07 §5 引用 K1/W4 参考重放 12/12；
`scripts/map-harness` identity 20 案是**合成参考模型**，AG1 执行计划 §1 记为 20/20 参考切片通过
（不是产品证据）。本 AIRR 未运行产品实现；AT-01/02/10/21 仍为 **Not run**。

### 1.3 非目标（明确不做）

- 不做 Assembly UI、mates、3D mate solver（AG6，ADR-MAP-12）；只冻结 mate connector 身份。
- 不用 kernel FaceId/EdgeId 直接充当 sketch region/topology 应用身份（ADR-G2-07 §2.1）。
- 不批量改写旧文档；不做 schema downgrade；不接入 TrueForm/内核替换。
- 不在本 AIRR 实现 QueryEngine（ADR-MAP-06）或选择 UI 状态机。
- 不新增第二套数据库、渲染平台、undo/选择权威；不改变单写者模型。
- 本次任务不写产品代码、不提交、不启动 live 栈、不宣称 AG1/Gate 关闭。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | BIS/EC 元素与 aspect、事务、依赖关系 | `ElementMultiAspect`、`ExternalSourceAspect`（scope/kind/identifier/version/checksum）、`ElementDrivesElement`、`BriefcaseTxns`、`FederationGuid` | `itwinjs-core/core/backend/src/ElementAspect.ts`、`Relationship.ts`、`core/common/src/ElementProps.ts` | 复用（存储/事务/可选通知）；不当作命名服务语义 |
| luban-cad/packages/editor | 标准工具基类/编辑生命周期 | `EditTools`、`Sketch.*` 工具基座 | `luban-cad/packages/editor/{common,frontend,backend}` | 不适用（不改工具生命周期） |
| luban-cad/packages/viewer | 草图曲线/尺寸/拓扑装饰、选择投影 | `SketchCurvesDecoration`、`BrepTopologyDecoration`、连接/选择投影 | `luban-cad/packages/viewer/src/viewport/decorations/` | 复用显示投影；装饰件不持有身份事实 |
| luban-cad/packages/shared | 跨仓契约 | `LubanFeatureRpcInterface` 1.87.0；`FeatureTreeEntry.stableId?`；`LubanTopologyId{nodeId,entityId}`；`BodyRef/bodyKey`；`SketchExternalReferenceDto`；`SketchRegionDto`（无 regionId） | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 扩展（additive；接口版本 bump） |
| 私有 backend/modeling-server | FeatureService、schema、region extractor、OpLog、rebuild/preflight | 类别级：特征 params 权威、region 提取、写事务/undo、schema 迁移 | 仓外私有；公开仓只引用契约与类别 | 扩展（命名服务/resolver/preflight 在私有仓实现） |
| 私有 backend/webhook-agent | baseline/版本/发布 | baseline 生成、对象存储 | 仓外私有 | 不适用（不产生几何格式变化） |
| imodel-native | 内核 face/edge 拓扑 ID | `SolidKernel.h`、BRep face/edge ID（私有证据） | 仓外私有 | 不适用/不新增；kernel ID 不作应用持久身份 |
| imodelhub-services | changeset/version/checkpoint 存储 | 官方 changesets/NV/checkpoint 语义 | GHCR 镜像 | 复用版本语义；不改 REST 契约 |
| 官方 clients/BisSchemas | BIS/EC schema、Units、关系 | `ExternalSourceAspect`、BIS `Units`、EC 查询 | `itwinjs-core`/`BisSchemas` | 复用模式与 schema 机制 |
| DanQing/参考项目 | 无直接身份能力 | — | 未接入 | 不适用 |
| scripts/map-harness | 可执行参考模型 | `lib/naming-service.mjs`（ID-first、签名仅校验、split/merge/copy/fork/import/undo） | `scripts/map-harness/` | 复用**语义**为规格；不把工具代码当产品实现 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建的理由/新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 文档作用域不透明 ID 分配 | `FederationGuid`、ECInstanceId、kernel ID | 低 | **新建**（backend 命名服务） | 现有 ID 是存储/内核句柄，无文档作用域生命周期/复用语义；ADR-MAP-03 要求统一命名服务 | MIT/自研 |
| 命名记录、tombstone、lineage 持久化 | BIS Element/ElementMultiAspect + `LubanCAD` EC schema | 高 | **复用 BIS/EC 存储，新增 schema 类/aspect** | 单一事实源在 iModel；不建第二套数据库；需 schema 版本与迁移 | MIT |
| 导入来源/版本/校验和 | `ExternalSourceAspect` | 中 | **复用** | `scope/kind/identifier/version/checksum` 适合 import provenance 与 re-import 检测；不承担 split/merge 生命周期 | MIT |
| 依赖/变更通知 | `ElementDrivesElement` | 中 | **复用为可选通知/依赖适配器** | 不把每个引用边都做成 EDE element（规模/权威风险）；命名解析由服务负责 | MIT |
| sketch entity/vertex/constraint 身份 | K1 additive `stableId`（ADR-G2-07） | 中 | **扩展** | 保留旧局部 int dual-read；新增 vertex/role 绑定；禁止 nearest-point 重绑 | MIT/自研 |
| region 身份 | extractor 签名 + K1 `regionId` + naming service | 中 | **扩展** | 签名只做 matcher；ID 由命名服务分配；split/merge/delete/copy/inherit/rename 规则归服务 | MIT/自研 |
| TopologyRef（face/edge/vertex） | `LubanTopologyId` + 可选 kernel persistent id | 低-中 | **扩展** | 增加 `RefScope/body/kind/validity/cardinality`；0/1/>1 fail-closed；不新增 native API | MIT |
| body/part/output/feature 引用 | `FeatureTreeEntry.stableId`、`BodyRef`、`FeatureOp.targetBodyId(s)` | 低-中 | **扩展 + 新建** `BodyId/PartId/OutputRef/FeatureInstanceId/OccurrencePath` | ECInstanceId 只作存储句柄；`PartRef` 不得等同 `BodyRef`；输出身份创建时分配 | MIT/自研 |
| mate connector 身份 | 普通 feature 输出 + QuerySpec owner/attachTo | 低 | **新建契约**（复用 feature/output 机制） | 15+ Part Studio 接口消费 MateConnectorRef；AG1/AG2 冻结，AG6 才做 mates | MIT |
| copy/fork/import/restore/undo 规则 | BriefcaseTxns/OpLog/FeatureOp | 中 | **复用事务/undo，命名规则新建** | 不新造 undo 状态机；ID 规则必须集中，不散落在各 feature | MIT |
| Query/选择引用 | `QuerySpec`（ADR-MAP-06）、现有 selection 权威 | 中 | **复用** | 命名服务只解析 QuerySpec 产出的 PersistentRef；不建第二套查询代数 | MIT |
| UI 选择/显示 | `store.canvas.selection`、viewer 装饰件 | 高 | **复用** | 不新增选择状态机；只扩展持久引用携带与失效态显示 | MIT |
| 依赖/反向索引（首切片） | 从 feature params 派生索引 | 中 | **新建派生索引** | 不新增持久 schema 的首切片；规模需要时再评估 BIS Relationship（另立 ADR） | MIT |
| 参考实现 | `scripts/map-harness/lib/naming-service.mjs` | 高（参考） | **复用语义，不复制为产品** | 参考模型已编码 ID-first、无 positional fallback、lineage、undo 高水位；产品实现须在私有 backend 重建并真栈验证 | MIT（工具） |

**身份语义要点（实现必须逐条落测试）**

- ID 不透明、文档作用域、永不复用；删除即 tombstone；split 产生新 ID 并记 `splitOf`，merge
  保留目标 ID 并记 `mergedFrom`；copy/fork/import 重生成并维护映射；undo 恢复原 ID。
- `RegionRef/TopologyRef/OutputRef/MateConnectorRef` 均带或显式继承 `RefScope{documentRef,
  workspaceRef, versionRef, configContext}`；**禁止 head fallback**；同文档继承必须写成规则。
- 解析四态 `resolved/stale/ambiguous/unsupported`；`stale(missing|deleted|revision)`；
  face/edge/vertex 的 0/1/>1 都必须显式处理；顶点要么稳定要么 `unsupported`。
- `Feature.stableId` 必须成为 feature 全路径身份（当前仅为 `FeatureTreeEntry.stableId?`）；
  `FeatureOp` 的 `opId/baseRevision` 幂等信封是 AG4/WP-10 依赖，不阻塞 AG1 身份，但影响
  copy/undo 验收，需在实现计划中列依赖。
- MateConnectorRef 只冻结身份与 ≥3 消费接口 round-trip（mirror plane/pattern axis/extrude
  direction）；其余 15+ 接口迁移归 AG2 registry，不在本 AIRR 一次性改完。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 选择/树/对话框消费带 scope 的持久引用与失效态；不新增选择权威 | 无 | 无 | 单测 + 真栈 e2e | shared → backend → web 同批 |
| shared | additive DTO：`StableId`、`RegionRef`、`TopologyRef`、`OutputRef`、`BodyId/PartId`、`FeatureInstanceId`、`RefScope`；`FeatureTreeEntry`/sketch DTO 扩展；`interfaceVersion` bump（建议 1.88.0，最终以 CCB 为准） | 无（类型层） | 无 | shared tsc/vitest + contract-freeze | 先发 |
| viewer | 装饰件显示引用状态/失效提示（可选） | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动；标准工具/事务不变 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动；仅消费 BIS/EC/quantity 类 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动；不得把私有 native 证据写入公开仓 | 无 | 无 | 私有仓回归 | 不涉及 |
| modeling-server | 命名服务、schema/aspect、resolver、preflight、迁移、FeatureOp 引用写入 | 新 schema/aspect + 迁移 | 无 native | StandaloneDb + 契约 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动（params/BIS 仍 opaque JSON/存储） | 无 | 无 | 回归 | 不涉及 |

- **版本兼容矩阵**：旧后端忽略新增可选字段；旧文档 dual-read；新写入要求新后端；`shared`
  `strict:false`（X-11）削弱类型约束，且 backend zod 存在 21 类中 16 类 strip 未知键
  （program §0.3），新增字段必须避开被 strip 的路径并加运行时断言。
- **配对 PR**：shared + 私有 backend + web 同批；`docs/architecture/contract-freeze.json`
  与 `INTERFACE-FREEZE-MATRIX.md` 同 PR 更新；未配对不得单独 `--update` 冻结清单。
- **发布顺序**：shared → backend → web；本 AIRR 不发布。无新增宿主端口（`docs/PORTS.md`）。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；命名记录（ID、tombstone、lineage、scope）存 BIS；
  signature 是派生 matcher；ECInstanceId 只是 BIS 存储句柄，不是设计身份。
- **schema/params 变化与迁移**：新增 `LubanCAD` 命名 schema 类/aspect（文档级），版本化；
  旧局部 int/area index/裸 `{nodeId,entityId}` 只读 dual-read；唯一映射才迁移，否则
  `legacy-unresolved` + 重选；未知高版本 fail-closed；不批量改写旧文档。
- **旧数据 fixture**：至少覆盖简单草图、带孔 region、cross-sketch `endVertexRef`、pattern/mirror
  body、旧 feature stableId 1.0.2/1.0.3、旧 `{nodeId,entityId}`；只读/迁移/回滚三态。
- **事务边界**：ID 分配/tombstone/lineage 与设计变更在同一 `FeatureOp`/`BriefcaseTxns` 事务；
  preflight 先于写事务，失败零写；读取 API 不得隐式触发 rebuild/分配。
- **Undo/redo**：undo 恢复原 ID 与原目标；copy/fork/import 产生新 ID；内部迁移/重建不得进入
  用户 undo 栈；native undo 不是用户 undo 权威（X-05、X-15 仍在）。
- **写租约/权限/限流**：沿用现有写租约/ACL/限流；resolver 在服务端写前执行；不新增旁路；
  真实用户归因进入 changeset/OpLog/audit。
- **密钥/日志/审计**：ID 不透明，不写几何/kernel 细节；日志不含私有路径/密钥/native 证据；
  破坏性 remap/拒绝/迁移报告进入审计。
- **P0 例外**：本 AIRR 不申请新 P0 例外。实现会触碰既有 X-05（草图整体覆写 op 不可逆）、
  X-11（`strict:false`）、X-15（autosave push 清 undo）；若 lazy migration 需要写旧文档，
  必须另行登记时限例外或由 Owner 批准迁移方案。

**公私边界**：本文件与 shared DTO 属公开仓；私有 backend 的 schema/源码/native 证据只留私有仓。
公开仓不出现私有路径、密钥、native 构建证据或客户数据。

---

## 6. 性能与渲染

- 解析按引用数量 O(refs)，signature 按 `sketchRevision` 缓存；常规读路径不扫描全文档；
  冷开只加载命名记录/索引。
- 规模验收：1k 实体/5k 约束、冷开、undo、copy/fork；阈值/机器/fixture/seed 必须由 Owner
  按 AT-12 先书面批准，本 AIRR 不写具体数字。
- 渲染不变：身份服务不进入渲染管线；viewer 仅显示投影/失效态。无视觉基线变更。

---

## 7. 测试证据

- **单元**：ID 分配/不复用/tombstone；lineage split/merge；copy/fork/import remap；restore
  两态；undo 高水位；resolver 四态；cardinality 0/1/>1；RefScope 继承/禁止 head fallback。
- **StandaloneDb 集成**：schema/aspect 往返；冷开/undo；旧 fixture dual-read/迁移/失败；
  preflight 零写；FeatureOp/resolver 同事务。
- **真栈 e2e**：草图引用 → extrude/revolve/hole；删除/split/merge/copy/fork/restore；冷重开；
  body/part/output；mate connector ≥3 消费接口 round-trip；undo/redo。
- **失败注入/负路径**：缺失/损坏命名状态、重复 ID、lineage cycle、signature collision、
  unknown high schema version、ambiguous/stale ref、preflight 部分失败。
- **当前状态**：`scripts/map-harness/corpus/identity/adversarial.json` 20 案为 skeleton；
  `run-identity.mjs` 参考切片通过（AG1 执行计划 §1），**不构成产品证据**。产品实现与真栈
  测试均 **Not run**。
- **known-red**：对称/多交叉 spline 仍是 fail-closed（ADR-G2-07）；ADR-MAP-03 要求命名服务
  给确定性归属或 fail-closed，不得永久 out-of-full 豁免——该冲突列入 §9 待决，未静默改判。

---

## 8. 回滚与发布

- **回滚方式**：写 v2 默认 off（feature flag）；旧读路径保留 dual-read；关闭 v2 后新写入停止，
  已有新字段保持只读；不删除/不回滚 schema。
- **按域回滚**：sketch/region 可退回 K1 plan A（仍 fail-closed）；body/part/mate/occurrence
  **没有 K1 可退**，只能 read-only 写冻结或经过测试的 down-migration/remap（带备份/checkpoint/
  回滚与停止判据），不得声称“退回 K1”。
- **数据迁移回滚**：保留旧字段；lazy migration 记录报告；失败不写库；不做 schema downgrade；
  迁移中断可恢复。
- **产物/镜像 provenance**：backend 产物 commit/digest 可查；shared/docs 同批；不发布 native。
- **兼容窗口**：至少 N-1 旧文档/旧客户端只读；跨版本 restore 必须拒绝或生成 current head。
- **发布门**：AIRR Owner approved 2026-12-06 + 实现级 ADR/schema 审阅 + 私有仓
  StandaloneDb/真栈证据 + contract-freeze 更新；本 AIRR 不发布、不宣称 Gate。

---

## 9. 评审结论

- 复用矩阵完成：**是**（引用 BIS/EC、ExternalSourceAspect、ElementDrivesElement、shared 现有
  身份字段、map-harness 参考模型）
- 跨仓影响明确：**是**（shared/web/backend；viewer/editor 预期无改；native 不改）
- P0 例外已登记：**否**（本 AIRR 不申请新例外；X-05/X-11/X-15 为实现既有债务）
- ADR：**需要**（ADR-MAP-03 已批准契约；仍需 BIS schema/迁移/实现级 ADR 或批准附录）
- Owner 签字：**chenjinxian / Approved 2026-12-06（owner-acting；非附条件批准）**
- 结论：**Approved 2026-12-06**（实现就绪基线；不等于实现完成/release/Gate）
- ARB/Security/Legal：未独立签字；许可项保持 blocked。

### 9.1 待决/开放问题（批准后保持 open，转实施待解项；不得用实现绕过）

1. **ADR-MAP-03 vs ADR-G2-07 §2.6**：K1 plan A 已把对称/多交叉 spline 列为 out-of-full；
   ADR-MAP-03 要求命名服务确定归属或 fail-closed、不得永久豁免。需 Owner/ARB 明确是
   “naming service 优先”还是“保留 out-of-full 边界”。
2. **公开 DTO 与 ADR 描述漂移**：ADR-MAP-03 §1.2 称 K1 已有持久 `regionId/RegionRef`，但当前
   `luban-cad/packages/shared` 的 `SketchRegionDto` 无 `regionId`，也未导出 `RegionRef`。实现前
   必须核对私有 backend 的 K1 实际落地范围，不得在公开契约上假设已存在。
3. **RefScope/version pin 依赖 WP-12A（AG2）**：typed tabs/WorkspaceRef/VersionRef/ConfigContext
   尚未成为公开契约；AG1 只能先做同文档 + 当前 changeset/workspace 的显式规则，跨文档/version
   pin 不得假装完成，也不能退回 head fallback。
4. **FeatureOp 命令信封**：`opId/baseRevision/idempotency` 属 AG4/WP-10；copy/undo/重试验收
   需与之对齐，但不得因此推迟身份层。
5. **MateConnectorRef 消费面**：15+ 接口迁移归 AG2 registry；本 AIRR 只冻结身份与 ≥3 代表接口，
   避免一次性改 122 接口。
6. **私有 backend 访问限制**：本 AIRR 只能做类别级评审；schema 类名、resolver 实现、迁移脚本
   必须在私有仓另行评审并回填受控证据指针（公开仓不写私有路径/native 证据）。
