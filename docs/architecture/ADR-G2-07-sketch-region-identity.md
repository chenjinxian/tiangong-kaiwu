# ADR-G2-07：草图区域与 B-rep 拓扑身份分层

> 状态：**Proposed；Owner+ARB approved plan A 2026-12-01（owner acting as ARB；fail-closed/out-of-full，M5 后置）；不是冻结、不是实现授权。**
> 日期：2026-11-30
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §2.6/§3.3、
> `STAGE-0-DECISION-REGISTER-2026-12.md` D17/U1/U2、K1/W4、
> `AIRR-2026-12-SKETCH-REGION-IDENTITY.md`、`ADR-G2-02-output-topology-selection.md`。
> 影响面：shared Sketch DTO、extractor、RegionRef、特征依赖/预检、kernel TopologyRef、
> 旧 params 迁移、w4/Onshape parity、冷开/undo。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **当前草图身份不足。** `SketchEntityDto/SketchConstraintDto` 使用 per-sketch
   局部整数 ID；UI 以 `max(id)+1` 分配，delete+recreate 可复用旧 ID。
   `SketchRegionDto` 只有 area/outerEntityIds/holeEntityIds/boundaries；没有
   `regionId`、`signature`、方向或 revision。`regions[]` 下标是按面积排序的结果，
   `requireSketchRegions` 只检查 index 边界，不验证身份。
2. **下游依赖裸 index/面积会静默改指。** W4 已证：面积翻转、split/merge、
   boolean/revolve 都会改变 index 指向；继续增加特征会扩大静默错误面。
3. **extractor 能提供常见类稳定签名。** K1：持久 `regionId` + 主 fragment/方向
   签名在冷开、undo/redo、面积翻转、尺寸/弦移动、hole 拓扑不变时稳定；W4
   12/12 重放；额外 26 regions 中 25 唯一。
4. **但完整身份不可由当前 extractor 保证。** 对称/多交叉 spline 的 wave-f
   两个 lobe 主签名相同；小扰动翻转 secondary/tertiary；cubic BSpline 的
   `closestPoint` attribution 会漏掉 spline；wave-f lobe 0 在当前 kernel op8
   Sweep 直接失败（65542）。
5. **kernel FaceId 不是 sketch region ID。** BRepCore 的 FaceId/EdgeId 持久，
   但 split 会继承、boolean 可 multi-hit、相邻 planar regions 可合并、编辑后同一
   ID 可指不同面；没有 loop-ID API。kernel 只能拥有 B-rep face/edge 身份。

## 2. 决策

### 2.1 身份分层

- **extractor/application 拥有 sketch loop/region 身份。**
- **kernel 拥有 B-rep face/edge 身份。**
- kernel FaceId/EdgeId 不得用作 sketch region ID；extractor signature 不得持久化
  为 B-rep face ref。

### 2.2 草图实体与约束

- `SketchEntityDto`/`SketchConstraintDto` 增加 additive `stableId`；在 save、
  cold open、undo/redo、copy/mirror/import 后保持；新引用不得使用局部整数 ID。
- 旧文档局部 ID 保留为 legacy；不得在编辑后静默迁移。

### 2.3 RegionRef 与签名

- `SketchRegionDto` 增加 `regionId`、主 `signature`、`identityState`。
- 主签名 = outer + 每个 hole 的 canonical token set：
  `(source stableId, traversal direction sign)`；identity 不包含 area、centroid、
  boundary anchor、region ordinal、fragment count。
- `RegionRef{sketchId, signature, regionId?, paramsVersion}` 取代裸
  `regions:number[]`/`regionIndex`；下游 feature 必须引用 RegionRef。
- 精确 resolver：1 命中 → OK；0 → missing；>1 → ambiguous；全部 fail-closed；
  **禁止** area/centroid/index/anchor fallback。
- Preflight：应用拟议 sketch 编辑 → 重新 extract → 解析所有依赖 RegionRef；
  只有唯一且身份不变才允许写入；否则零写并给结构化报告。
- 依赖索引覆盖 sketch entities/constraints/plane/face、feature ports、instance/
  part/body/config；不得只检查 region index bounds。

### 2.4 Kernel TopologyRef

- kernel face/edge ref 必须带 document/workspace/version/body/kind/validity 与
  cardinality guard；`FacesFromId` 返回 0 或 >1 时必须 fail-closed，不得任选一面。
- split 继承 ID 时，新增/旧 ID 的语义必须由 feature 层显式处理；boolean 后
  multi-hit 必须报告，不得假装 1:1。
- 若长期需要稳定 sketch loop/face ID，另立 M5 持久 region 服务或 kernel loop
  API；不在本 ADR 中假设其存在。

### 2.5 Fail-closed 类（FC-A..G）

- **FC-A** 主签名 collision（>1 region 相同 outer/hole token set）；
- **FC-B** 编辑后 stored signature 缺失（delete/split/merge/direction flip/seam）；
- **FC-C** attribution 不可用/歧义（coincident curves、cubic `closestPoint` miss、
  非 bridge fragment 未匹配）；
- **FC-D** 旧 index-only params 在编辑后未迁移；
- **FC-E** kernel face ref 0/>1 或缺 body/version scope；
- **FC-F** region 无法被 kernel 求值/挤出（wave-f lobe 0 op8 65542）；
- **FC-G** 编辑后主签名变化（deformation/topology 不稳定）。
- 所有 fail-closed 必须结构化报告并阻止写入；不得静默重选。

### 2.6 范围与 ARB

- 若 owner/ARB 要求 Phase 1A 稳定选择对称/多交叉 spline，则 K1 判 **FAIL/NO-GO**，
  必须另立 M5 持久 loop/face/region 服务，并修 spline 挤出与 cubic attribution。
- ARB 已于 2026-12-01 批准方案 A，把该类排除出 “full”，K1 为
  **CONDITIONAL PASS**；必须在 capability matrix/Onshape parity 中显式标注
  out-of-full。
- RegionRef/schema 仍未冻结，不得宣称全 spline 覆盖。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 继续局部 int + 面积排序 | 拒绝 | 已证静默改指；不能承受增加特征 |
| 只用 fragment+方向签名 | 条件采用 | 常见类稳定；对称/多交叉 collision 必须 fail-closed |
| 只用 kernel FaceId | 拒绝 | split/boolean/merge/reuse 语义不符合 sketch region |
| extractor 签名 + kernel TopologyRef 分层 | 采用 | 职责清晰；可 fail-closed；可渐进修复 |
| 立即上 M5 持久 loop/face | 后置 | 当前无实现证据；若 ARB 要求全 spline 则成为前置 |
| area/centroid/index fallback | 拒绝 | 静默 retarget，违反 0 silent retarget |

## 4. 后果

### 正面

- 常见类 sketch region 可在冷开/undo/rebuild 后稳定解析；下游不再依赖面积顺序。
- sketch 与 B-rep 身份边界清晰；kernel 拓扑变更可通过 cardinality guard 暴露。
- fail-closed 类可测试、可审计；避免“看起来能选”的静默错误。

### 负面/风险

- 对称/多交叉 spline 和 cubic attribution 需要修复或明确 out-of-full；商业承诺
  必须收窄。
- 需要 additive stableId/RegionRef/依赖索引/preflight 的产品化与旧文档迁移。
- kernel 无 loop-ID API；长期若需稳定 loop 身份，M5 是额外工程。
- 决策已由 owner 以 ARB 身份批准（2026-12-01），但 schema/port freeze 仍不能发生。

## 5. 证据

- K1：W4 12/12、26 regions/25 unique、wave-f collision、op8 65542、
  cubic attribution 4.24/4.27 vs sampling 0、kernel 15/15。
- K1 manifest：`K1-EVIDENCE-MANIFEST.json` 存于仓外受控证据库
  `stage0-20261201`，SHA-256
  `d81687d67f2243bbd1340e2c326d574847e3f5b37f280b5886bd8dc3cfd0ecd0`；
  决策已由 owner 以 ARB 身份批准，但未冻结。
- W4/C3/C7 12/12 与历史 identity 证据；本 ADR 不依赖私有源码。

## 6. 未决 owner/ARB 事项

- U1：extractor vs kernel loop/face；对称/多交叉 spline 类；cubic/wave-f 修复
  或 out-of-full；ARB 签字或 M5。
- U2：stableId/dependency index/plane source/破坏性编辑默认。
- U11：文档/stage map/命名 owner。

## 7. 不宣称

- 不宣称所有 sketch region（含对称/多交叉 spline）已有唯一持久身份；
- 不宣称 kernel FaceId 可替代 sketch region ID；
- 不宣称 K1 full 范围已覆盖或可冻结 schema/RegionRef（ARB 已批准 plan A）；
- 不勾 G0/G1/G2/G3；不替代 owner/ARB/法务签字。
