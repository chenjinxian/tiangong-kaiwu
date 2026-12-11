# AF-2 R2 精确版本门实现证据（2026-12-11）

> **状态：Owner-directed default-off 实现证据（类别级报告值；非产品证据、
> 非签署记录、非发布/启用；未改公共契约）。**
> CCB-20261211-004 已于 2026-12-11 由 `chenjinxian` 按 X-38 签署；
> 仍未发布、未产品启用；shadow 真栈待补。
>
> 依据：[`AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`](./AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md)
> （Proposed / Owner-directed）、
> [`AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`](./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md)。
> 私有 backend 实现，default off；公共仓不可独立复现，以下只写类别级结果。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 实现范围（类别级）

- 私有 `RPC_VERSION_GATE_MODE=off|shadow|enforce`，缺省 **off**；非法值
  构造期 fail-closed。
- **off**：不解析/不遍历/不新增日志，响应字节级不变。
- **shadow**：计算投影计划并输出脱敏、限速观测（method/version/action/
  field paths），响应不变。
- **enforce**：省略客户端声明版本之后引入的 optional additive 字段；
  旧字段名称/值/键序逐字保留；required 字段或 post-version DTO variant
  无法无损投影时 typed fail-closed；缺失/非法/跨 major/高于服务端版本
  拒绝。
- 客户端版本来源：复用 iTwin 已校验的
  `RpcInvocation.current(impl).request.operation.interfaceVersion`，未自造
  第二套握手/header。
- 注册表按 `(method, fieldPath, minClientVersion)`，数组通配；首切片覆盖
  `getFeatureTree`（1.70/1.87/1.88 additive 字段）与 `getHistoryTree`
  （1.91 required DTO 面）。
- 未新增 RPC 方法/签名/header/稳定错误码；wire 仅用既有
  `IModelError`/`IncompatibleVersion`（135168）；写路径未接线、无入站
  strip。

## 2. 证据（类别级报告值）

| 等级 | 证据 | 结果 |
|---|---|---|
| E0 | 新进程 tsc | **exit 0 / 0 errors** |
| E1 | R2 定向（私有） | **3 files / 53 tests passed / 0 failed**（注册表/投影/边界/config） |
| E1 | 私有全量单测 | **388 files passed / 1 skipped；4831 passed / 1 expected fail / 24 skipped / 0 failed** |
| E3 | 隔离真栈 enforce | **46 checks / 0 failures**：1.90 客户端旧方法与 1.91 结果一致；1.86 无 1.86 后 additive 字段（R2+v2-fields 组合）；1.90 调 1.91 `getHistoryTree` 被拒（135168，无 rows/base）；畸形版本由 iTwin 握手中止；零写/ACL 不变 |

## 3. 限制与未证明

- shadow 仅由单测/集成证明，未单独跑 shadow 真栈。
- 真栈 1.86 字段面是 R2 与 `RPC_V2_FIELDS_MODE` 的组合结果；R2 单字段
  省略由注入注册表/mock 边界证明。
- 生产面暂无真实 >1.91 DTO variant；variant 规则框架已测试但无真实 1.92
  数据；1.92 导出后需重跑。
- 未改 shared/`interfaceVersion`/RPC 方法/DTO/写路径；无新稳定错误码；
  CCB-20261211-004 仍 Proposed/未签。
- 未产品启用/发布/迁移；R2 不替代客户端严格解析或配对发布。

## 4. 不宣称

- 不宣称 R2 已冻结/已签/已产品启用/已发布，或旧客户端已受生产保护。
- 不宣称 shadow 真栈/真实 >1.91 variant 已证明。
- 不宣称 typed rows/B-lite/1.92 sketch owner 因 R2 可用。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
  仍是产品默认写路径。**

---

*AF-2 R2 精确版本门实现证据（类别级，2026-12-11）；default off；
未 commit/push/publish；Gate 不变。*
