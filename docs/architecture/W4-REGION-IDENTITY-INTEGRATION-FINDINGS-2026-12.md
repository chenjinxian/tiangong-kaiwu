# W4 SPIKE-ID-01 — Sketch/Region 身份真实集成发现（2026-12）

> 状态：**REAL INTEGRATION EVIDENCE — R1 CONFIRMED；AIRR A1–A8 NOT MET。**
> 12/12 个预注册 fixture 期望命中：11 个 R1 风险复现 + 1 个签名设计缺口。
> 这是风险证据，不是 Spike 通过，也不是 AIRR 验收。
> 真实运行：StandaloneDb + 真实 sketch solver + 面域提取 + FeatureOp/EDE rebuild +
> native kernel；未启动 live Hub/MS/worker/web；未改产品源码/测试/配置；未提交。

## 1. 方法

- 在仓外临时 runner 中导入私有 modeling-server 源码（只读），驱动真实
  StandaloneDb、sketch solver、面域提取、FeatureService/FeatureOp、EDE 与 native
  extrude/hole；冷重开通过 `rebuildAll`/重新打开真实库。
- 几何数值来自真实 `getMassProperties()`；不是合成模型。
- 前端区域/点/轴/顶点引用与守卫为源码审计；浏览器未运行。
- 测试矩阵预注册了每个场景的预期机制；fixture 的 “PASS” 只表示观察符合风险预期，
  不代表 AIRR 通过。

## 2. 真实机制

Feature params 存的是**数组位置**，每次求值都重新提取并排序：

1. 面域提取按净面积降序排序；同面积时以最小外环源实体 id 作为排序 tie-break。
2. 面域 DTO 只有面积/外环实体 id 集/边界，没有 regionId、signature 或 sketch
   revision。
3. `regions:number[]` 是当前数组的位置；legacy `regionIndex` 是单元素简写；缺省
   消费端取 `[0]`（最大面域）。
4. 解析/更新只检查“索引是否越界”，不检查它是否仍指向同一面域；草图更新、删除、
   重编号没有按 region 的下游依赖守卫。
5. 点/轴/顶点引用使用局部整数 entity id；删除最高 id 后新建实体可能复用该 id。
6. 跨草图 `endVertexRef.sketchId` 既不参与作用域拒绝，也不建立 FeatureDrives 依赖边。

结论：region 身份只在一次 rebuild 内有效；任何改变面域集合/顺序的草图编辑都可能
改变存储位置的含义，而 params 完全不变。

## 3. 真实复现矩阵

| # | 场景 | 观察 | 结果 | AIRR |
|---:|---|---|---|---|
| A | 面积翻转，`regions:[0]` | 环 25.717 → 盘 20.357 mm³；feature 仍 status 0 | REPRODUCED | A4 fail |
| B | A 之后冷重开 | 仍是错误目标 20.357；`regions[0]` 为盘 | REPRODUCED | A8 fail |
| C | 删除被选中的环 | `updateSketch` 成功；25.717 → 6.283；status 0 | REPRODUCED | A2/A4 fail |
| C2 | 删除另一个环 | feature status 1，但旧 6.283 body 几何仍可读 | REPRODUCED | A2/A8 fail |
| D | 拆分被选面域 | 32 → 16；status 0 | REPRODUCED | A4 fail |
| E | 提议的实体集签名 | 整圆 + 弦产生两个面，外环都是 `[21,31]`、无孔、面积 6.283185307、方向相同 | **DESIGN GAP** | A4 design fail |
| F | 合并拆分的面域 | 16 → 32；status 0 | REPRODUCED | A4 fail |
| J | `booleanSubtract` 面积翻转 | 1000 mm³ block 被环切 935.707，翻转后切盘 949.109；status 0 | REPRODUCED | A4 fail |
| K | `revolve` 面积翻转 | 环旋成 323.164，翻转后盘旋成 255.809；status 0 | REPRODUCED | A4 fail |
| G | hole `pointIds` + id 复用 | 孔从 (2,2) 移到 (7.5,7.5)，体积不变，质心 x 5.0973→4.9189，status 0 | REPRODUCED | A1/A2 fail |
| H | 跨草图 `endVertexRef` | 删除 profile 被拒绝；删除 vertex sketch 成功；extrude status 0 + 旧 500 mm³；冷重开后 status 1 但旧几何仍在 | REPRODUCED | A2/A8 fail |
| I | legacy 持久形态 | 只存 `{profile:[],distance:2,sketchId,regions:[0]}`，无 signature/regionId/paramsVersion | REPRODUCED | A5/A7 fail |

A3（约束 stableId）与 A6 未运行；浏览器 UI、Briefcase push/pull、native undo/redo、
变量驱动的翻转、跨 Part Studio scope 泄漏、历史 legacy 迁移 fixture 未覆盖。

## 4. 签名方案的关键缺口

W4 原型使用的实体集签名 `outer[sorted IDs]|holes[sorted IDs]` 在真实提取结果上：

| 场景 | 旧签名匹配数 | 预期 | 结果 |
|---|---:|---|---|
| 面积翻转，原环 | 1 | 1 | 成立（不再依赖面积顺序） |
| 面积翻转，原盘 | 1 | 1 | 成立 |
| 删除被选环 | 0 | 0 | fail-closed |
| 拆分整方形 | 0 | 0 | fail-closed |
| 合并半方形 | 0 | 0 | fail-closed |
| 整圆 + 弦的任一半圆 | **2** | 1 | **碰撞/歧义** |

即使加入 AIRR 提到的 loop roles/orientation，也不足以区分这两个半圆：它们的外环
源实体集相同、无孔、面积相同、方向相同；区分它们需要 loop fragment 的拓扑信息
（哪一段圆弧/哪一侧边界）或 kernel 的持久 face identity。实体 stableId 能修复
点/轴/顶点 id 复用，但不能单独构成 region 身份。

因此 D17-3 不能按“实体集签名 + regionId 可选”直接冻结；至少需要：

- loop-fragment/topology identity（fragment 所属边、参数区间/侧别），或
- kernel 持久 face ID（并证明跨 rebuild/冷开稳定），或
- 两者结合，并保留“缺失/歧义 fail-closed”。

### 迁移与守卫

- legacy 行只有位置索引；编辑后无法可靠反推用户原意，应标 `legacy-unresolved`/
  fail-closed，不得静默迁移。
- 仅阻止删除/重编号不够：**split-by-addition** 也会改指；preflight 应在应用草图
  编辑后重跑真实提取并解析存储签名，只允许“唯一不变”，拒绝 missing/ambiguous。
- 面积并列顺序不是契约；同面积 tie-break 不能作为身份。
- 外部/投影实体 id 按 block 分配；旧 UI index 没有 sketch revision，stale UI
  选择也会改指。

## 5. 对决策的含义

- R1 已在真实产品代码中确认，不是理论风险；AIRR A1/A2/A4/A5/A7/A8 未满足，
  A3/A6 未运行；不能宣称 identity 已解或冻结 C1–C4/G2。
- 现有语义原型中的 stableId/依赖守卫方向仍有效，但 region 签名必须升级为
  loop-fragment/topology identity；否则真实圆+弦场景会歧义。
- D17-3 的推荐值应从“签名”改为“fragment+方向主签名 + fail-closed；对称/多交叉
  spline 类需要持久 loop/face ID”；v2 原型已验证常见形状 25/26 唯一、原圆+弦碰撞
  被解决，但对称 spline 碰撞与 extractor 归因缺口仍存在；在 ARB 确认前保持
  Proposed。常见形状切片可先行，但不能宣称全场景覆盖。
- 真实 UI/协作/undo/cache 路径未覆盖；与 CACHE-01 的 stale cache 问题叠加时，
  可能出现“索引改指 + 旧缓存”双重错误，需在 D20/D17 联调时覆盖。

## 6. v2 loop-fragment 签名原型（temp-only，2026-11-30）

在真实提取结果上继续做 v2 签名原型（未改产品/契约）：

- 每个 loop fragment 的 token = `(source stable entity id, sign(fragment tangent ·
  source tangent))`；region 主签名 = 外环 token 集合 + 每个 hole 的 token 集合。
  只做精确主签名匹配：1 个 → OK；0 个 → missing；>1 个 → ambiguous；全部
  fail-closed，不回退面积/索引/anchor。
- 12/12 个真实 fixture 按设计解析：面积翻转、冷重开、删除/拆分/合并、boolean/
  revolve 的 sketch 层、hole/point refs、legacy policy 均符合预期。
- 额外 10 个真实形状 / 26 个 region：25/26 唯一。原来的整圆+弦碰撞被
  `circle21|+ / line31|+` 与 `circle21|+ / line31|-` 区分，且在直径/偏心/延长弦和
  y=2.5/2.2/1.8/1.5 变化下稳定。
- **新的真实碰撞**：对称圆 + 三次样条的 wave-f 两个面得到相同主签名
  `O{circle21|+, spline31|-}`；这是对称性导致的镜像面，任何仅由源实体/方向重算的
  规范签名都无法区分。二次/三次判别在该形状上不稳定（样条微扰即变化），因此
  必须 fail-closed；要覆盖该类面，需要 **持久 loop/face ID**（extractor 或 kernel），
  不能再用面积/质心等易变 tie-break。
- **当前 extractor 归因缺口**：对测试的 cubic BSpline fragment，`closestPoint`
  归因失败（距离 4.24/1.5，而采样到样条距离为 0），导致 `outerEntityIds` 漏掉
  样条实体；v2 原型用稳健采样通过，但产品化需要修 extractor 归因或保留 source
  reference。该修正是 backend 几何/归因改动，不需要 native kernel 改动。
- 推荐切片：stableId + 主签名/regionId + paramsVersion/identityState 的加法契约；
  extractor 持久 stableId、方向 token 与稳健归因；精确 resolver + 全 params 依赖
  索引 + 应用编辑后 preflight；前端存签名/legacy-unresolved reselect；迁移只在显式
  upgrade window、under lock、编辑前完成；最后再评估持久 loop/face ID 作为全
  spline/对称覆盖的独立决策。
- 证据在仓外临时工作区（`V2-IDENTITY-REPORT.md` 与 `v2-signature-result.json`；
  K1 manifest 已转存受控证据库 `stage0-20261201`）；这是设计证据，不是 AIRR A4
  验收或 D17-3 冻结。

## 7. 证据与不宣称

- 临时 fixture/日志/JSON 在仓外临时工作区（路径不写入公开仓）；产品仓库未改。
- 私有 backend 文件路径不进入本文；只保留行为/契约级描述。
- 未验证浏览器、Briefcase、Hub、worker、多会话、native undo、变量驱动翻转。
- 无修复、无 Spike PASS、无 AIRR 验收、无 Gate/G2 变化。
