# ADR-MAP-11：文件互操作与导入身份（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 日期：2026-12-05
> 范围修订：**D1-2 的 STEP 产品范围修订方向已获 Owner 批准**：STEP AP203/AP214
> 导入+导出是商用首日**范围修订方向**；该批准不是对外可用承诺、不是许可结论、
> 排产或接线授权（ADR-G0-07 的范围/承诺条款按 §1.8 修订）。
> 契约状态：**Draft（目标契约，未冻结）**；验收状态：**not-run**。
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP-D20、MAP-I23、WP-21、
> AT-01/AT-23）、ADR-MAP-02、ADR-MAP-03、ADR-G0-07、ADR-G0-05、
> Onshape op 规格 B.15、Part Studio 规格 §3.7.12/§3.7.13/§3.10/§3.13.4。
> 影响面：ImportExportJob、IO SPI、typed tabs/artifact provenance、import feature、
> Body/Part/Topology 身份、CAS、导出读路径、格式能力账本、许可与发布门。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码路径、密钥、native 构建证据或客户数据。

---

## 1. 背景与当前事实

1. **当前唯一已交付的格式代码是 ASCII DXF 草图导入**：支持 LINE/CIRCLE/ARC/
   POINT/LWPOLYLINE（含 bulge）及受限三次四控制点 SPLINE；读取 `$INSUNITS`
   并换算到毫米，缺省毫米；忽略 BLOCKS/INSERT 等且返回跳过数量；DWG 拒收。
   其实体 ID 仍是既有草图局部整数分配，不是本 ADR 的目标持久身份。
2. **mesh 只有底座，没有产品 reader/writer**：现有 polyface/facet/exportGraphics
   类能力不构成 STL/OBJ/3MF/GLTF 产品格式支持，单位、材质、诊断与回滚未闭环。
3. **后端 GLTF“导出”是占位，不是可用导出能力**；不得据名称、路径或占位响应
   在账本中标记 `full`，也不得把它当作 GLTF 精确 CAD 交换。
4. **STEP/IGES/Parasolid 当前没有文件 I/O，也没有已接线翻译器**；ACIS InterOp
   为 `blocked-license`。原生可运行、UI 隐藏或文档计划均不等于许可或实现。
5. **当前没有目标态 ImportExportJob**：格式探测、配额、超时、取消、幂等、审计、
   对象存储结果与大文件隔离尚未形成产品闭环；绝不能在 MS 会话事件循环同步转换。
6. Onshape 参考提供语义而非我们的后端 API：`opImportForeign` 消费上传 blob，
   含 flatten/yAxisIsUp/isModifiable；插入 DXF、图片与 CSV 变量属于不同落地形态；
   Derived 是跨上下文派生，不等于文件导入。
7. ADR-MAP-03 已决定：import 重生成平台持久 ID、保留 `origin:"imported"`、
   re-import 驱动稳定 ID remap；ADR-MAP-02 已决定 CAS、valid revision 与 MS/GS
   写回边界。本 ADR 把二者落到文件互操作，不另造身份或 artifact 权威。
8. **范围与许可必须分开**：Owner 已批准 STEP 的 D1-2 产品承诺**方向**。
   **本 ADR 显式修订 ADR-G0-07 的范围/承诺条款**：ADR-G0-07 选择 mesh+DXF 为
   近期范围、并把“对外 STEP 能力承诺”列为失败条件；本 ADR 把“STEP in/out 作为
   商用首日目标”纳入**范围修订方向**。在 Legal 书面结论前：
   - 该方向**不是对外可用的承诺**，不得在产品/UI/营销中宣称 STEP 可用；
   - ADR-G0-07 的**不排产、不接线、入口 fail-closed** 约束继续有效；
   - 仅允许**可逆的**法务/采购评估与契约设计。
   换言之：范围方向已批准，**对外可用承诺仍未批准**，实现/接线仍 blocked。

## 2. 决策

### 2.1 格式分级与诚实现状

| 格式 | 目标范围与理由 | 当前状态/边界 |
|---|---|---|
| **STEP AP203/AP214** | **商用首日导入+导出**；供应商与制造业中性精确 BRep 交换是真实用户门槛 | 产品方向已批准；实现仍为 `blocked-license` + 未实现，Legal 前不排产/接线 |
| **STL** | **商用首日导出**；面向打印/快速制造，显式网格化参数、单位与源 revision | 未实现产品 writer；mesh 不是精确交换，不得称 STEP 等价物 |
| **DXF 2D** | **商用首日导入+导出**；草图轮廓与切割/下料工作流，明确实体白名单、单位与跳过诊断 | 仅有上述 ASCII 导入切片；导出未实现；不是图纸/DWG 能力 |
| **图片** | **商用首日导入**；PNG/JPEG/GIF/BMP 作为草图底图，保持纵横比并可定位/缩放 | 未实现目标导入链；图片是 raster 引用，不矢量化、不冒充 profile/BRep |
| **CSV 变量** | **商用首日导入**；批量建立变量，复用单位/表达式/变量 history 契约 | 未实现；非法名、重复、类型/量纲错误、循环引用必须结构化失败 |
| mesh 导入 | **随后**：STL/OBJ/3MF/GLTF 作为 mesh bodies，服务扫描、打印与可视化资产 | 仅有底座；无产品 reader；禁止自动伪装成精确 BRep |
| Parasolid XT | **随后**：精确内核生态互操作，按实际客户需求与许可评估 | 无文件 I/O；许可与实现均未关闭 |
| IGES 导入 | **随后**：兼容存量曲面/线框数据，明确损耗与诊断 | 无文件 I/O；不得以 healing/facet 近似冒充精确结果 |
| DWG/PDF | **不属于本 ADR 的产品格式承诺** | 归 Drawing 域，独立 ADR、HLR/图纸语义与许可裁决；DXF 草图导入不得越界宣传 |

首日范围是产品优先级，不是“均已交付”。能力账本必须逐项保持
`full`/`approx`/`blocked-license`/`excluded-import`/`not-implemented` 的真实状态。

### 2.2 STEP 路线：可逆双轨评估，Legal 后才可选择实施路线

1. **主评估双轨并行**：
   - **(a) ACIS InterOp 许可谈判**：评估与现有内核的语义贴合、许可成本、部署/
     再分发与技术支持；今天是 `blocked-license`，书面 Legal 结论前禁止接线。
   - **(c) 商业 SDK 评估**：HOOPS Exchange / CAD Exchanger 类产品同级比较，
     覆盖 AP203/AP214、装配、单位、脏文件鲁棒性、部署形态、费用与供应商锁定。
2. **(b) OCCT 翻译服务只作商业路线均失败后的 fallback**：其许可、再分发、
   通知、部署与出口义务必须由 Legal 书面确认；本 ADR **不断言许可兼容性**，
   也不因“开源”而绕过评估或服务/native 入口许可门。
3. **(d) 自研 STEP reader 仅作 TrueForm 长期战略**：parser 的诚实工程估量为
   **约 3–6 个月**；生产级鲁棒性是**多个人年**，主要成本来自各厂商脏文件、
   容差/拓扑修复、回归语料与长期维护，不把“能解析样例”当作生产可用。
4. (a)/(c) 评估完成后必须按 **成本 / 鲁棒性 / 战略匹配** 单选主路线并形成
   书面选择记录；不得让两个翻译器长期成为同 revision 的隐含双权威。
5. 当前只允许可逆的法务、采购、评估与契约设计。**Legal 批准前不得排期实现、
   不得接线、不得开放假入口**；任何后续 PoC/实现仍须独立 AIRR、许可与回滚批准。

### 2.3 四模型平面与独立作业面的职责

```text
上传源 → Document plane（typed artifact/tab + hash + ACL/provenance）
       → Job plane（ImportExportJob + versioned IO backend）
       → CAS 翻译产物 + source-key/lineage manifest
       → Modeling plane（import feature → import op → bodies/ports/id-map）
       → Projection plane（valid revision 的只读显示/选择投影）

导出：pin 的 valid output revision → Job plane → CAS 导出 artifact → Document plane
```

| 平面 | 唯一职责 | 禁止事项 |
|---|---|---|
| **Document plane** | 拥有上传源与导出 artifact、typed tabs、ACL、版本与 provenance | 不以 UserLabel 前缀发现；不把源文件字节当 body 身份 |
| **Definition plane** | import feature 的 params/revision、单位/装配/坐标策略、QuerySpec 与变量定义 | 不保存 vendor session/kernel handle；不把翻译结果当设计事实 |
| **Modeling plane** | `opImportForeign` 等价 op 消费翻译产物，创建 body-set/ports/provenance/id-map | 不解析大文件、不访问网络、不绕开 ordered history/op savepoint |
| **Projection plane** | 只读显示、mesh/图像投影与导出选择投影 | 不用渲染 facet 冒充精确导出，不消费 stale/faulted revision |
| **Job plane（独立服务作业面）** | 格式探测、单位、装配策略、quota/timeout/cancel/idempotency/audit，结果写对象存储 | **绝不进入 MS 会话事件循环**；blocked 格式不得排队 |

**ImportExportJob 最小契约**：`jobId/idempotencyKey/actor/tenant`、方向与格式、
源 artifact+hash、目标 `WorkspaceRef`、精确 `sourceToken/outputRevision`（导出）、
单位与坐标变换、flatten/assembly 策略、backendId/backendVersion/spiVersion、
quota/deadline/cancel 状态、诊断与审计、结果 CAS locators。服务入口先做格式与
许可解析；拒绝时返回稳定错误且不制造“排队后失败”的假作业。

**文档 artifact provenance 最小字段**：

```text
ArtifactProvenance {
  artifactId, typedTabId, kind: uploadedSource | translated | exported | image | csv
  sourceFormat, formatVariant, sourceHash, byteLength
  exactness: exact | mesh | raster | variables | mixed
  sourceUnitSystem, resolvedUnitSystem, unitScaleToCanonical
  translator?: { backendId, backendVersion, spiVersion }
  sourceOutputRef?: OutputRef | OutputRef[],  // 导出源的完整 OutputRef（含 scope/featureId/portId/revision），多输出用数组；不得只用裸 sourceOutputRevision
  sourceToken?, createdByJobId, diagnostics
}
```

- 源文件使用 typed **Imported** tab；导出结果使用 typed **Exported** artifact/tab，
  均可被文档权限、生命周期与下载路径寻址，不进入 Part Studio 几何事实源。
- `sourceHash` 只做完整性、去重与同源变更检测；**不是 OutputRef/BodyId**。
  CAS 与 GC/pin 遵循 ADR-MAP-02；导出 artifact 必须回指精确 valid output revision。
- 单位缺失时按格式规范或用户显式选择处理；目标链路不得静默猜单位。既有 DXF
  缺省毫米只是 legacy 行为，不能扩展成所有格式的隐式规则。

### 2.4 导入是有历史的特征，身份先于实现

1. **import feature/leaf**：CAD body 导入在 ordered history 中创建普通 import
   feature，经标准 command/事务提交；undo/rollback/cold-open 与下游 dirty closure
   有效。其 params 固定 `sourceArtifactRef+sourceHash`、格式、单位/坐标/装配策略、
   `importRevision`、translator envelope；不把 blob 字节塞进 feature params。
2. **provenance 全链贯通**：import feature、OutputRef、BodyId/PartId、entity
   provenance 与导出 manifest 均保留根 `origin:"imported"`。后续 modify 追加
   creatorOp/lineage，不得把“已修改”误报成原生参数化创建，也不得抹去来源。
3. **首次导入重生成平台 ID**：翻译器提供 `sourceEntityKey` 与 source lineage；
   naming service 为 body/topology/output 分配新的不透明平台 ID，并持久化
   `{importFeatureId, importRevision, sourceEntityKey, entityKind} ↔ platformId`。
   外部文件 ID、数组下标、ECInstanceId、内核 handle、content hash 均不直接上任。
4. **导入后是普通模型公民**：body/output 可被 `qCreatedBy(importFeature)` 等
   QuerySpec 选中，并生成带 RefScope/validity/cardinality 的 TopologyRef；
   几何相同的不同实例仍有不同平台 ID，不得按形状合并。
5. **mesh 保真**：mesh body 永远 `geometryKind:"mesh"`；Body/Output 身份与
   `qCreatedBy` 一致，BRep-only Query/TopologyRef 能力显式 `unsupported` 并
   fail-closed。不得通过假 BRep 化、隐式 healing 或 facet 重包装宣称精确导入。
6. **re-import/update 同一 source** 不新建无关联叶子，而是同一 import feature
   的新 `importRevision`：
   - 以新 source artifact/hash 重新翻译，保留旧 revision 与旧 CAS artifact；
   - naming service 只依据**跨 revision 显式 source-key/lineage map** 保留、添加、
     tombstone 或 split/merge 平台 ID，并更新下游引用；
   - 未变化但 source key 稳定者保留 ID；新增者分配新 ID；消失者 tombstone；
     undo 恢复原 ID 与 map，不改写历史 changeset；
   - 格式或 backend 无法提供稳定跨版本键时，仅接受翻译器明确证明的一对一
     lineage；其余标 `stale|ambiguous|unsupported`、保留 last-healthy、阻断下游，
     必要时要求用户重选/HITL；
   - **禁止签名猜测**：不得用面积、质心、形状 hash、面数、邻接相似度、bbox、
     数组顺序或 nearest-match 决定 remap。
7. **实现前置门**：新 import feature、新格式导入与 re-import 不得早于 AG1
   身份设施落地；完整 WP-21 还依赖 AG3 的 WP-04A/07/18。既有 ASCII DXF
   importer 可维护但不得扩张为身份豁免或宣称已完成目标架构迁移。

### 2.5 DXF、图片、CSV 与 Derived 的落地边界

- **DXF 2D**：经文档 artifact 与作业链进入草图导入命令；创建实体/顶点时分配
  AG1 稳定 ID，单位与不支持实体诊断显式，Insert 是一个 undo group。DXF 导出
  只消费指定有效 sketch/profile revision，不用屏幕投影伪造二维几何。
- **图片**：作为 sketch image entity 引用文档图片 artifact，保存 transform、
  maintainAspectRatio 与来源；默认下边水平约束遵循参考接口。它不是 Decal、
  材质、矢量化轮廓或精确几何输入。
- **CSV 变量**：生成变量 history 行/操作组，而非 body import feature；复用统一
  `ValueWithUnits`/表达式与作用域规则，整批校验、逐项诊断，失败不得半批静默成功。
- **Derived**：是源 Document/Workspace/Version/Config 的跨上下文派生，走
  `opMergeContexts + trackThroughMerge` 与显式版本 pin；不是上传文件 import，
  不得用 source blob/hash 代替 Derived 引用或跨上下文身份映射。

### 2.6 版本化、可替换且中立的 IO SPI

翻译器是 **job-plane backend**，位于 solver/kernel-neutral IO SPI 之后，能力声明与
MAP-D9 的 op 级 capability 模型同构。SPI 至少包含：

```text
IoCapability { spiVersion, backendId, backendVersion, formats[], directions[],
               exactness[], assemblySupport, unitSupport, sourceIdentitySupport }
TranslateRequest { source/exportArtifactLocators, format, units, assemblyPolicy,
                   coordinatePolicy, sourceRevision?, limits, diagnosticsPolicy }
TranslateResult { resultArtifactLocators[], sourceEntities[], sourceLineage[],
                  geometryKinds[], payloadTags[], warnings[], backendReceipt }
```

- SPI 控制面不出现 ACIS/OCCT/商业 SDK 类型、kernel session、solver handle 或
  native pointer；unsupported capability 在排队前 fail-closed。
- 大几何通过 CAS locator 传递；payload 带 `format/kernel/writer/minReader` 标签，
  Modeling plane 只接纳受支持的 tagged payload。SPI 中立不等于忽略内核格式。
- `sourceEntities/sourceLineage` 是身份映射输入，不是平台 ID；backend 必须说明
  其跨 revision 稳定性，不能把一次运行顺序伪装成稳定 source key。
- import feature 只固定源 artifact 与逻辑 translator envelope；翻译产物是派生
  artifact。因此 ACIS InterOp ↔ OCCT ↔ 商业 SDK 可在**新 import revision**上
  替换，经 revalidate/remap 后使用，**不要求迁移既有模型设计记录**。
- backend/version 升级必须显式触发新 job/revision；旧 revision 永远绑定原
  envelope 与 retained artifact，不得后台重解释并静默改变几何或拓扑。

## 3. 方案比较与选择规则

| 方案 | 优点 | 主要代价/风险 | 本 ADR 结论 |
|---|---|---|---|
| (a) ACIS InterOp | 与现内核接近，潜在集成与拓扑映射成本较低 | 当前未授权；许可/分发/出口与供应商成本；锁定 | 与 (c) 并行可逆评估；Legal 前 blocked |
| (c) HOOPS Exchange / CAD Exchanger 类 | 成熟格式覆盖、脏文件经验、商业支持 | 采购/运行费、部署与再分发条款、外部依赖 | 与 (a) 并行评估；未预选厂商 |
| (b) OCCT 独立翻译服务 | 商业路线失败时可控 fallback，SPI 可隔离 | 许可义务待 Legal；鲁棒性/运维/格式差异需实证 | 仅 fallback；不断言兼容，不默认接线 |
| (d) TrueForm 自研 STEP reader | 长期自主可控、与自研内核战略一致 | parser 约 3–6 月；生产鲁棒性多人年，脏文件主导 | 仅长期战略，不作首日交付捷径 |
| MS 内同步转换 | 表面接入快 | 阻塞事件循环、扩大崩溃爆炸半径、无配额隔离 | 拒绝 |
| 导入即一次性 body 快照 | 短期简单 | 无 undo/rollback/re-import，必然 silent retarget | 拒绝 |
| 几何签名自动 remap | 看似无需 source identity | 对称/同形/重排会误配，已违反 MAP-D2 | 拒绝；歧义 fail-closed |

主路线评分必须包含：全生命周期成本与许可、AP203/AP214 dirty-vendor corpus
成功率与诊断、单位/装配/属性保真、故障隔离与性能、部署/出口适配、对 TrueForm
与 IO SPI 的长期战略匹配。最终选择未作出前，账本不得写“STEP 路线已定”。

## 4. 后果与风险

**正面**

- STEP 产品承诺与 Legal/实现门被清楚分离，既不再遗漏商用首日需求，也不制造空承诺。
- 导入成为可撤销、可重建、可更新的历史节点；来源与 mesh/exact 语义可审计。
- 作业面隔离大文件与第三方翻译器；IO SPI 保留采购、fallback 与 TrueForm 演进空间。
- valid revision + CAS + source lineage 使导出可复现，re-import 不靠几何猜测。

**代价/风险**

- 首日 STEP 仍受不可控 Legal/采购周期阻塞；本 ADR 不缩短也不掩盖该周期。
- source identity 并非所有格式天然具备；不能稳定 remap 时必须承认降级与重选成本。
- typed artifacts、作业配额、CAS 保留、审计与多版本 backend 增加平台运营复杂度。
- 商业 SDK/OCCT 的几何与拓扑差异可能改变下游引用；替换必须 revalidate/remap，
  不能以“SPI 相同”推定“结果完全相同”。
- 图片、CSV、DXF 分属不同域契约；若强行复用 body import feature 会制造第二事实源。

## 5. 迁移、切换与回滚

1. **当前无 STEP/IGES/Parasolid 导入数据迁移**；不得先写未授权格式再补迁移。
2. **legacy DXF**：保留现有导入能力及限制；目标迁移按 AG1 为实体/顶点分配
   稳定 ID。旧局部 ID 只在唯一映射时 dual-read，否则 `legacy-unresolved` +
   重选，禁止按面积/下标/最近点静默修复。
3. **默认关闭与入口拒绝**：新格式功能开关默认 OFF；服务/native 入口均做
   许可与能力检查，blocked 格式零排队、零模型写、稳定错误、保留旧几何。
4. **backend 切换只作用于新 job/revision**：旧 OutputRef、importRevision、artifact
   与 translator envelope 不动；新结果通过 conformance、身份 remap 和差异验收后
   才提交。失败时取消新 job、保留 last-healthy，不回退成 MS 同步翻译。
5. **回滚**：路由可切回上一已批准 backend/version 处理新作业；旧 revision 继续
   读其 pin 的 artifact。若许可撤回，立即停用相应读写与分发，已有模型历史不被
   重写；能否继续分发既有产物仍服从 Legal。
6. **取消/失败原子性**：翻译取消或失败不产生部分 import feature；提交失败零
   模型修改。已提交导入的撤销走标准 undo，不由后台 job 擅自删除用户历史。
7. **清理**：源/翻译/导出 artifact 按 CAS 可达性、版本 pin 与保留策略清理；
   不得因换 backend 或删 job 记录误删仍被 Named Version/checkpoint 引用的结果。

## 6. 验收（全部 not-run）

| 映射 | 必须通过的可执行证据 |
|---|---|
| **AT-23 / history** | import feature 在中间历史位置可 undo/rollback/cold-open；`origin:"imported"` 与 qCreatedBy 全链正确；失败零部分修改 |
| **AT-23 + AT-01 / re-import** | 同形异体、重排、增删、split/merge、单位变化与 backend 切换语料；仅显式 source lineage remap；**0 silent retarget** |
| **AT-01 / 负例** | source-key 重复、缺失、碰撞及 0/1/>1 映射全部 resolved 或 fail-closed；无面积/质心/hash/index/nearest/signature fallback；undo 恢复原 ID |
| **AT-23 / mesh** | STL/OBJ/3MF/GLTF 各代表 fixture 保持 `geometryKind:mesh`、单位与显式诊断；BRep-only 查询 unsupported；无隐式 BRep 化 |
| **AT-23 / job** | 格式探测、单位、assembly flatten、quota/timeout/cancel/idempotency/audit、CAS 完整性齐备；长任务不占 MS 事件循环 |
| **AT-23 / export** | STEP/STL/DXF 只读 pin 的 valid output revision；stale/faulted/head-fallback 请求拒绝；导出回指源 revision 与 backend envelope |
| **AT-23 / licensing** | ACIS InterOp/OCCT/商业 SDK/Parasolid/IGES 未批准路径在服务与 native 入口均 fail-closed；blocked 格式无法进入队列或经旁路触达 |
| **AT-23 / STEP corpus** | Legal 后按选定路线执行 AP203/AP214 导入、导出、round-trip、装配、单位与 dirty-vendor 文件矩阵；近似/修复逐项披露，不自动记 `full` |
| **AT-23 / 其它首日格式** | DXF 单位/白名单/跳过诊断与 round-trip；图片纵横比/来源/缺失失败；CSV 重复/非法/量纲/循环失败且无半批静默成功 |
| **AT-23 / replaceability** | SPI conformance 使用确定性测试 backend + 一个真实 backend；命名第二生产 backend 后必须增加同 corpus 差分与新 revision 无模型迁移证明 |

这些验收进入 `scripts/map-harness/corpus/{interop,import-identity}` 的规划；
当前没有运行新栈、没有通过记录、没有格式 `full` 结论。阈值、fixture 与合法
语料来源须先登记，不能用占位 GLTF、截图或渲染 facet 充当导出金标。

## 7. 不宣称

- 不宣称 STEP/IGES/Parasolid 已有文件 I/O、翻译器、许可或产品可用性；不宣称
  已在 (a)/(c) 中选定最终路线，也不宣称 OCCT 许可兼容。
- 不宣称 D1-2 的 Owner 范围批准等于 Legal 批准、排产、实现或发布授权。
- 不宣称 ImportExportJob、IO SPI、typed Imported/Exported tabs、CAS 或 import
  feature 已实现；不宣称 AG1/AG3 已退出。
- 不宣称 mesh 产品 reader/writer 已实现；不宣称 GLTF 占位导出可用；不宣称
  DXF 草图导入等于 Drawing/DWG/PDF 能力。
- 不宣称自研 STEP parser 能在 3–6 个月达到生产鲁棒性；该数字仅限 parser 量级。
- 不宣称 re-import 在所有格式都能自动保 ID；无稳定 source lineage 时必须降级或
  fail-closed，不宣称几何签名可以解决。
- 不宣称 Derived、精确 healing、工程图、HLR、多用户、HA 或生产发布已就绪。
- 不宣称 AT-01/AT-23 已运行或通过；不改变 G0 NO-GO、G1 0/15、Stage 1 未启动。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（含 D1-2 STEP 产品范围修订方向；非实现授权）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（许可/分发/出口） | 待独立书面结论 | — | 未签；所有相关实现与接线保持 blocked |
