# Stage 0b S9 持久化 Schema 决策包

> 状态：**Owner direction + ARB approval（2026-12-01，方案 A：语义对象集/所有权/cleanup A1；最终 BIS 基类/几何映射留 schema ADR；owner acting as ARB）；不是冻结、不是实现授权。**
> 日期：2026-12-01
> 关联：`STAGE-0-DECISION-REGISTER-2026-12.md` U3/U4/U5/U6、D11/D17/D18、
> `ADR-G2-05`、S9/S10 temp BIS 原型、`S6-PRODUCT-WRITE-ENTRY-INVENTORY-2026-12.md`。
> 本包只使用公开/脱敏证据；不含私有源码、路径、密钥或 native 构建证据。

## 1. 需要 ARB/owner 决定什么

S9 temp 原型已证明下列对象/语义可实现，但**不是产品 schema**。Stage 0b 要冻结
语义对象集/所有权/cleanup，还是继续推迟到 Stage 1A？需要决定：

- **方案 A（推荐）**：现在批准**语义对象集 + 所有权/级联 + fault/config cleanup
  方向**；最终 BIS 基类/几何映射/索引留到 schema ADR/Stage 1A 首切片，不冻结
  temp schema。
- **方案 B**：要求 Stage 1A 前完成最终 BIS 基类/几何映射/schema 设计并一并冻结；
  Stage 1A 延后，范围更大。

## 1.1 Owner 已批准方向（2026-12-01）

Owner 选择 **方案 A**，并于 2026-12-01 以 ARB 身份批准：语义对象集/所有权/级联；
config 删除 feature 采用 **A1 级联删除 + audit**；Part 字段按 U3 收窄为
name/material/appearance/body identity；最终 BIS 基类/几何映射/索引留 schema
ADR/Stage 1A 首切片；temp schema 不冻结、不提升。N6 延后、N7/GPL 仅开发、
真实 Hub lock/lease 为 G1 residual。

## 2. 语义对象集（S9 原型已验证）

| 对象/关系 | 关键字段/语义 | 所有权/级联 |
|---|---|---|
| `LubanFeature` | 稳定 featureId、type、historyPos、paramsVersion、params、status（active/suppressed/failed/warning/missing-ref/rollback-only）、fault/release-blocked、finalState | feature 拥有端口；删除级联 ports/edges |
| `LubanPort` | portId、owner feature、direction、name/kind、cardinality | owned child；删除 feature 级联；不允许 orphan |
| `LubanPortDrivesPort` | sourcePort→targetPort EDE | 由 L2 校验单 producer/consumer；重复 pair 拒绝 |
| `LubanFeatureInstance` | instanceId、featureId、pattern/mirror kind、index、skipped、seed 顺序 | owned by pattern/mirror feature；删除级联 |
| `LubanPart` | name/material/appearance/body identity；PN/revision/state 受 U3 暂缓 | Part 拥有 Body；删除 Part 级联 Body |
| `LubanBody` | bodyId、kind、lifecycle（created/consumed/kept） | owned by Part；boolean consumed 语义 |
| `LubanConfigOverlay/Value` | configId/name/active；target stableId、param、value、suppressed、visible | overlay 不 feature-owned；删除 feature 需要 cleanup |
| fault/repair | failed/missing-ref/healthy moment/last healthy geometry/release blocker | 随 feature 持久化；不冒充 current |
| feature-set 输入 | pattern/mirror 按 feature-list order 选择 | 由 L2 校验顺序/存在性 |

**Part 字段边界**：Phase 1 只保留 name/material/appearance/body identity；
Part Number/Revision/state 与 D1 冲突（U3），未修订前不得进入 schema 或 S9 验收。

## 3. 必须决定的 cleanup 语义

1. **删除 feature 时的 config overlay 引用**：
   - 方案 A1（推荐）：显式级联删除指向该 feature 的 config values，并写 audit/
     changeset evidence；用户在删除确认中可见影响。
   - 方案 A2：保留 orphan value，标记 `unresolved`，阻止 release/写入直到清理；
     实现/UX 更复杂，但不丢失配置意图。
2. **删除 Part/Body**：Part 删除级联 Body；Body consumed/kept 必须有显式生命周期，
   不得“最近 body”回退。
3. **删除 pattern/mirror feature**：级联实例/端口/边；feature-set 引用必须一并
   清理或 fail-closed。
4. **外部引用/plane/face**：删除源后 missing-ref/fail-closed，不静默 detached。
5. **旧 fixture/迁移**：删除前 fixture 只读可开；schema additive 迁移 + 回滚；
   legacy 行不得静默重写。

## 4. 仍 open 的技术问题

- 最终 BIS 基类：temp 以 `GraphicalElement3d` 为方便基类，**不是产品决定**；
  Feature/Port/Part/Body/Instance/Config 的真实 BIS 基类、几何映射、索引、
  DgnDb 兼容需 ARB/BIS review。
- `FeatureState` 的 warning/rollback-only/missing-ref 与 UI 语义映射。
- config value 是否 feature-owned；本包建议否，采用显式 cleanup。
- Part/Body 与 PhysicalModel/DefinitionModel 的 scope/几何承载。
- 多 Part Studio/typed tab/version ref 的 schema 接缝。
- 这些未决项不能靠 temp prototype 自动关闭。

## 5. ARB 裁决点

1. 是否批准方案 A 的语义对象集/所有权/级联，作为 Stage 1A 的 additive schema
   方向（最终基类/几何映射留 schema ADR）？
2. config overlay 删除 feature 的 cleanup 选 A1（级联+audit）还是 A2（orphan
   unresolved）？
3. Part 字段是否按 U3 仅 name/material/appearance/body identity，PN/revision/
   state 推迟？
4. fault/repair/release-blocked 是否作为 Phase 1 持久状态？
5. 旧 fixture/迁移/回滚由谁验收；temp schema 是否允许作为参考但不得提升？
6. schema/port/ABI 冻结时点：Stage 0b 出口还是 Stage 1A 首切片？

**推荐**：批准方案 A 的对象/所有权/cleanup 方向；Part 字段按 U3 收窄；config
cleanup 选 A1；最终 BIS 基类/几何映射在 schema ADR/Stage 1A 首切片解决；temp
schema 不冻结、不提升。

## 6. 不宣称

- 不宣称本对象集已获 ARB/owner 签字，或 temp schema 可冻结/发布。
- 不宣称 Part metadata、config cleanup、fault/repair 已产品化。
- 不改变 G0/G1/G2/G3；不替代 owner/ARB/法务签字。
