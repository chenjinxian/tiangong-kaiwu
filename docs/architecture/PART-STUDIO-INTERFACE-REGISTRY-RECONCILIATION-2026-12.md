# Part Studio 接口 registry 对账计划（AG0，2026-12-05）

> 状态：**Owner 批准的 AG0 交付物；不是接口覆盖声明、不是实现状态。**
> 配套机器可读文件：
> - `docs/parity/part-studio-interface-registry.schema.json`（registry 行 schema）
> - `docs/parity/part-studio-interface-needs-review.json`（needs-review/live-required 清单）

## 1. 口径对账

Part Studio 规格给出三套数字：

| 口径 | 数值 | 含义 |
|---|---|---|
| 官网页面数 | **158** | Part Studio 全部帮助页 |
| 语义接口数 | **150** | 去重后的语义接口（含 concept） |
| 非 concept 接口 | **122** | 目标接口数（本 registry 目标） |
| 分域子集 | **153** | 56 Sketch Tools + 81 Feature Tools + 16 概念/UI/表格/材料 |

**153 ≠ 122**：分域子集含 concept，且弧/矩形/多边形/阵列等变体页要合并为一个
语义接口 + 模式。**在去重依据写清前，不得冻结“122”作为接口总数。**

## 2. 去重规则（AG2 生成完整 122 行时逐条应用）

1. 同一语义工具的变体页合并为一个 `interfaceId` + `variant`（如 `Sketch/arc`
   的三点/同心/切线弧；`Sketch/rectangle` 的中心/角点矩形）。
2. 纯 concept/UI/表格/材料说明页标 `family: X`，只有影响接口的规则才抽取为
   共享契约（单位/选择/容差/配置），不单独成为几何接口。
3. 每个接口必须有：`interfaceId, family, name, availability, evidenceStatus,
   paramsVersion(0=占位), acceptance{normal,boundary,failure}, migration{fromLegacy}`。
4. `needs-review`/`live-required` 项在裁决/实测前：
   - `paramsVersion` 保持 0；
   - 对应字段标 blocked；
   - 不得记 full、不得进入 T3。
5. 19 个核心特征的 live UI 默认值作为 `defaultsEvidence` 的高置信来源；
   其余字段标 `doc-explicit`/`doc-implied`。

## 3. 与现有实现的关系

- 当前 21 个 FeatureType 是**迁移子集**，先迁入 registry，不冻结为最终全集。
- 当前 5 类草图实体 / 19 类约束是原型；草图域以 SK 规格 13 类实体 + §3.5.2
  约束全表为目标 catalog。
- 规格的局部数字 ID、`regionIndex`、`MateConnectorRef={id}` 不是最终身份；
  身份模型以 MAP-D2（持久命名服务 + 签名仅 matcher）为准。

## 4. AG0 退出判据对应

- 本计划 + `part-studio-interface-registry.schema.json` +
  `part-studio-interface-needs-review.json` 即满足 AG0 退出判据 #5
  （schema + 对账计划 + needs-review 清单）。
- **完整 122 行在 AG2/WP-06A 生成**，并逐行通过 AT-19/AT-20 的 T0–T3。

## 5. 不宣称

- 不宣称 122 接口已覆盖/已冻结；不宣称 needs-review 项已裁决；
- 不宣称本 registry 是实现状态；它是目标接口目录。
