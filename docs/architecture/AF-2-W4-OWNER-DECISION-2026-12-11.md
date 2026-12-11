# AF-2 W4 Owner 决策与 CCB 六项方向批准（2026-12-11）

> **状态：Owner 决策记录（2026-12-11）。不是 CCB/ARB 签字，不是接口冻结，
> 不是发布批准，不是实现完成宣告，不是 Gate/Stage 变化。**
>
> **后续状态（2026-12-11）**：CCB Approver 与 ARB 已由 Owner `chenjinxian`
> 按 Owner 指令签署（单人项目例外，EXCEPTIONS X-35），见
> [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)；
> 本文件 §2 第 1/2 项（CCB/ARB 独立签署）已完成记录；1.91 仍未发布、
> 未产品启用、未 Shipped。本文件其余内容保持为 2026-12-11 决策时的记录。
>
> 本文件记录 Owner 2026-12-11 对 AF-2 W4 范围与
> `CCB-20261211-001` 六项待决问题建议的批准。Owner 批准只授权
> **默认 off、诊断/取证范围**；该独立签署已于 2026-12-11 由 Owner
> `chenjinxian` 按单人项目例外 X-35 记录（见
> `CCB-20261211-001-DECISION-RECORD-2026-12-11.md`）；**G2 仍未冻结、
> 1.91 未发布/未启用**。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是
> 产品默认写路径。** 本文件不改变任何产品默认；未 commit/push/publish。

---

## 1. Owner 批准内容

### 1.1 CCB-20261211-001 六项方向（按建议批准）

| # | 待决问题 | Owner 批准方向 |
|---|---|---|
| 1 | 失败表达 | **1.91 保持 success-only `HistoryTreeReadResultV1` + typed RPC error**；不新增 failure envelope。若后续需要信封，另立 additive 提案并重新走 freeze，不得在 1.91 内暗改 DTO |
| 2 | 稳定码词表 | 冻结 **`history/read-disabled`**、**`history/read-unavailable`**、**`canonical-history-base-unavailable`** 三码及 fatal/非致命边界；旧客户端呈现按 typed error |
| 3 | 最小导出面 | 公共读面保留 `buildHistoryTreeReadResultV1`/`validateHistoryTreeReadResultV1` 与最小传递类型闭包；内部 parser/legacy 投影不导出 |
| 4 | 版本语义 | 本波维持包 semver `1.0.0` 与 `interfaceVersion` 1.91.0 **不对齐**并登记；不引入包 semver 对齐列车 |
| 5 | 旧客户端握手 | 接受 1.90 backend 无该方法时 1.91 web 的 `handshake-incompatible` 显式状态；**不新增 capability probe**（新契约另立提案） |
| 6 | web 读侧暴露 | **仅批准 default-off hook + 隐藏诊断**；不批准产品树接线、FeatureTree 数据面接入或用户可见 UI 入口 |

### 1.2 W4 范围与真栈 e2e 授权

- 允许在 web 增加**隐藏、flag-gated、非导航入口**的诊断面板，只消费
  `useHistoryTreeRead` 暴露的只读状态/摘要；必须满足：
  - `VITE_HISTORY_TREE_READ_MODE=off`（缺省）时零 RPC、零渲染、零布局影响；
  - `shadow`/`enforce` 且显式诊断开关打开时才渲染并发起一次按需读取；
  - 不挂 `useFeatureSystem.refresh`，不订阅 `onCommitted`/`onAfterUndoRedo`，
    不写 `store.tree`，不改 `FeatureTree`，不形成第二棵产品树；
  - 不把 `LegacyHistoryRowV1` 反向映射为 `FeatureTreeEntry`；不伪造 rows/base。
- 允许在**隔离真栈 + 显式 flag** 下运行 W4 专用 e2e，断言：
  - 产品树仍由 `getFeatureTree` 驱动，无第二棵树；
  - 无写/无 rebuild/无 undo 变化；
  - 后端 default-off 时诊断面板呈现稳定 `history/read-disabled`；
  - 后端 on 时呈现稳定 `history/read-unavailable` +
    `canonical-history-base-unavailable`，不呈现空树/伪造行。
- 允许为上述范围补齐 hook 的稳定错误分类与 jsdom 单测。

### 1.3 明确不批准

- **typed canonical rows/`deferredRows`/`legacyRows`/可计算 base**：仍被
  IT-1/IT-2/IT-3 与 canonical 持久化阻塞；启用须另立 AIRR 并完成正式裁决。
- 产品树替换、影子树、FeatureTree 数据面接入、用户可见入口、产品默认改变。
- 1.91 发布、配对发布、能力账本翻转（CCB/ARB 已于 2026-12-11 按 X-35
  签署，见决策记录；G2 仍未冻结）。
- 以本记录替代 CCB/ARB 独立签署记录（签署记录已另行存在）。

---

## 2. 正式动作状态（2026-12-11 后续更新）

1. **CCB**：**已完成**——`CCB-20261211-001` 由 `chenjinxian` 按 X-35
   签署（2026-12-11）；见决策记录。
2. **ARB**：**已完成**——同上（X-35）；不构成发布批准、不冻结 G2。
3. **typed rows**：**已另立 AIRR**
   （`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`）；Owner 2026-12-11
   批准 D-TR-1..10 并授权 B-lite default-off
   （`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`）；尚未实现/迁移/启用。
4. **发布**：仍未进行；需干净 bundle、真栈证据、release manifest/digest/
   provenance 等；当前 dirty bundle 不是 release。

---

## 3. 边界与不宣称

- 不宣称 1.91 已发布、已配对发布、已启用或 `getHistoryTree` 产品可用；
  1.91 contract change 已由 CCB/ARB 按 X-35 签署，但 G2 未冻结。
- 不宣称 W4 诊断面板是产品功能入口；它只是默认 off 的取证/诊断面。
- 不宣称 typed rows/base 已建立。
- 不宣称 Gate/Stage/release 任何状态变化。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；full=0；v1 默认。**
