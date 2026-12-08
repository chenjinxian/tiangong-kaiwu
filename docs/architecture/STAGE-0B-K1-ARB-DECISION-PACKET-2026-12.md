# Stage 0b K1 ARB 决策包：区域身份 fail-closed vs M5 持久 loop/face

> 状态：**Owner direction + ARB approval（2026-12-01，方案 A；owner acting as ARB）；不是冻结、不是实现授权。**
> 日期：2026-12-01
> 关联：`STAGE-0-DECISION-REGISTER-2026-12.md` U1/D17、
> `ADR-G2-07-sketch-region-identity.md`、K1/W4 证据、`ROUTE-VALIDATION...` §3.3/§3.7。
> 本包只使用公开/脱敏证据；不含私有源码、路径、密钥或 native 构建证据。

## 1. 需要 ARB/owner 决定什么

K1 已证明：常见类 sketch region 可用 extractor 持久 `regionId` + fragment/方向签名
稳定解析；但**对称/多交叉 spline、cubic BSpline attribution、wave-f 挤出**
无法由当前 extractor/kernel 唯一覆盖。Stage 1 只能二选一：

- **方案 A（推荐）**：Phase 1A 采用 extractor 签名 + 精确 resolver + FC-A..G
  fail-closed；把对称/多交叉 spline、cubic attribution、wave-f 类明确列为
  **out-of-full**，M5 再提供持久 loop/face/region 服务。
- **方案 B**：Stage 1 前先立 M5 持久 loop/face/region 服务，修 spline 挤出与
  cubic attribution；在完成前不进入 Stage 1A。范围更大、周期未知，但可争取
  full spline 覆盖。

## 1.1 Owner 已批准方向（2026-11-30）

Owner 选择 **方案 A**，并于 2026-12-01 以 ARB 身份批准：Phase 1A 采用 extractor
签名 + `RegionRef` + FC-A..G fail-closed；对称/多交叉 spline、cubic BSpline
attribution 缺陷、wave-f 类明确 out-of-full；M5 持久 loop/face/region 后置。
最终 BIS 基类/几何映射/schema ADR 的 additive 边界仍按 S9 packet。**Owner
strict directive 2026-12-01：N7/GPL（N6 转未来 backend；当前 SolveSpace）、真实 Hub 产品默认 lock 路径/lease
语义/用户归因、schema/legal 全部必须先关闭；不允许延后或开发-only 例外；
Stage 1A 不启动。**

## 2. K1 事实（证据摘要）

- W4 12/12；10 额外形状/26 regions → 25 唯一 + 1 主签名碰撞（wave-f）。
- extractor 签名跨冷开/undo/redo、面积翻转、尺寸移动、hole 拓扑不变稳定。
- wave-f 两 lobe 主签名相同；小扰动翻转 secondary/tertiary；wave-f lobe 0
  在当前 kernel op8 返回 65542，无法得到 face identity。
- cubic BSpline `closestPoint` attribution 漏匹配：sampling 距离 0，
  closestPoint 4.242641/4.272002。
- kernel FaceId/EdgeId 持久，但 split 继承、boolean multi-hit、相邻 planar
  region 合并、编辑后同一 ID 可换面；**无 loop-ID API**。
- K1 evidence manifest：`K1-EVIDENCE-MANIFEST.json` 存于仓外受控证据库
  `stage0-20261201`，SHA-256
  `d81687d67f2243bbd1340e2c326d574847e3f5b37f280b5886bd8dc3cfd0ecd0`；
  方案 A 已由 owner 以 ARB 身份批准（2026-12-01），但未冻结。

## 3. 方案 A（推荐）：fail-closed + out-of-full

**决策文本**

- extractor 拥有 sketch loop/region 身份；kernel 拥有 B-rep face/edge 身份。
- `SketchEntityDto/SketchConstraintDto` 加 additive `stableId`；
  `SketchRegionDto` 加 `regionId`、主 `signature`（outer + per-hole 的 source
  stableId + 方向）、`identityState`。
- `RegionRef{sketchId, signature, regionId?, paramsVersion}` 取代裸
  `regions:number[]`/`regionIndex`。
- 精确 resolver：1 命中 OK；0 missing；>1 ambiguous；全部 fail-closed；禁止
  area/centroid/index/anchor fallback。
- FC-A..G 全部结构化 fail-closed：signature collision、missing、attribution
  ambiguous、legacy index-only、kernel 0/>1 face、region 无法挤出、编辑后
  signature 变化。
- 对称/多交叉 spline、cubic attribution 缺陷、wave-f 区域在 Phase 1A
  **out-of-full**；UI/capability matrix/Onshape parity 必须显式标注，不得静默
  失败或“最近匹配”。
- Kernel `TopologyRef` 带 document/workspace/version/body/kind/validity +
  0/>1 cardinality guard；kernel FaceId 不得当 region ID。
- M5 作为后续独立决策：持久 loop/face/region 服务/内核 loop API，修
  spline 挤出与 cubic attribution；完成后才可提升 full 范围。

**优点**：可以进入 Stage 1A；不阻塞常见类；无 silent retarget；失败可测试、
可审计。**代价**：Phase 1A “full” 不包含上述类；需要在产品能力矩阵和销售/验收
口径中明确 out-of-full。

**Stage 1 入口影响**：Stage 1A 可以做 stableId/RegionRef/FC-A..G；Stage 1B/
Stage 2 不声称全 spline；M5 另行排期。

## 4. 方案 B：先 M5 持久 loop/face/region

**决策文本**

- Stage 1 前先立 M5：extractor 持久 region 服务或 kernel loop/face/region API。
- 同时修复 wave-f op8 65542 挤出与 cubic BSpline attribution。
- 在 M5 conformance/冷开/undo/boolean/revolve/split/merge 证据通过前，不进入
  Stage 1A。

**优点**：有机会覆盖对称/多交叉 spline 与 full 范围；避免先冻结一个后来要
替换的签名/RegionRef。**代价/风险**：M5 范围/周期未知；kernel loop API 不存在；
wave-f 挤出是 kernel 缺陷；可能显著延后 Stage 1；仍不能保证所有 spline 类唯一。

**Stage 1 入口影响**：Stage 1A 延后；需要新的 M5 AIRR/ADR、kernel/extractor
owner、conformance 和 ARB 签字。

## 5. ARB 裁决点

1. 是否接受方案 A 的 **out-of-full** 范围（对称/多交叉 spline、cubic
   attribution、wave-f），并在 capability matrix/parity oracle 中显式标注？
2. 是否接受 extractor 签名 + `RegionRef` + FC-A..G 作为 Phase 1A 契约？
3. 是否维持 kernel FaceId 只作 B-rep face/edge、0/>1 fail-closed，不作 region ID？
4. 若选方案 B，是否批准 M5 AIRR/ADR 并指定 kernel/extractor owner/时间线？
5. 是否要求 `RegionRef`/schema/ABI 在 Stage 0b 出口前冻结，还是 Stage 1A 内
   additive 演进？

**推荐**：方案 A；M5 作为后续独立决策。理由：常见类已 25/26 唯一；FC-A..G
可 fail-closed；不阻塞 Stage 1A；full spline 需要 kernel 级工作，不能在 Stage 0
伪造通过。

**裁决记录（2026-12-01）**：Owner 以 ARB 身份批准方案 A；接受 out-of-full 范围
（对称/多交叉 spline、cubic attribution、wave-f），接受 extractor 签名 +
`RegionRef` + FC-A..G 为 Phase 1A 契约，kernel FaceId 只作 B-rep 且 0/>1
fail-closed。schema/port/ABI 冻结仍未批准。

## 6. 不宣称

- 不宣称方案 A 是 schema/port/ABI 冻结或实现授权；不宣称 full spline/所有
  region 有唯一身份。
- 不宣称 kernel FaceId 可替代 sketch region ID。
- 不声称 M5 周期/可行性已证明；不改变 G0/G1/G2/G3。
