# AF-2 W1 Owner 决策记录（2026-12-11）

> **状态：Owner 决策已记录（2026-12-11，来自本会话 Owner 明确选择）。**
> 不是 CCB/ARB 独立签收、不是实现完成/证据、不是产品启用。
>
> **后续状态（2026-12-11）**：CCB Approver 与 ARB 已由 Owner `chenjinxian`
> 按 Owner 指令签署（单人项目例外，EXCEPTIONS X-35），见
> [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)；
> 本文件 §3 的“CCB/ARB 独立登记仍须出具”已由该记录完成；1.91 仍未发布、
> 未产品启用、未 Shipped。
>
> 日期：2026-12-11
> 决策主体：Owner（chenjinxian）
> 依据：
> - `AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md`
> - `AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md`
> - `AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`
> - Owner 2026-12-11 回答：“按计划 fail-closed/disabled-only（Recommended）”、
>   “批准进入 W1/1.91（Recommended）”。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 默认。**

---

## 1. 树干缺口裁决

| ID | 缺口 | Owner 选择 | 首切片行为 |
|---|---|---|---|
| **IT-1** | 草图/plane/variable 行无 `featureInstanceId`/`stableId` | **fail-closed** | 不扩展 owner kind、不合成身份；legacy 投影缺 owner → `legacy-unresolved/missing-feature-identity`；未来扩展另立 schema 版本 |
| **IT-2** | legacy `orderKey` 非唯一全序 | **fail-closed** | 不做读时归一化、不写回；歧义 → `legacy-unresolved`；未来确定性 tie-break 须 CCB 记录且只读 |
| **IT-3** | legacy-only 无 ordered-history base，只有 journalSeq | **disabled-only** | 禁止用 `journalSeq` 冒充 `revision`、禁止 `revision:0`/空 `rowsHash` 伪造；只有能从持久 canonical 状态计算 base 时才启用读面 |

## 2. W1 范围批准

Owner 批准进入 W1：**shared 导出最小读契约 + 1.91 `getHistoryTree` 声明 +
freeze/bundle/矩阵登记**，以继续 backend/web。

边界：

- additive、default off；旧 `getFeatureTree` 逐字兼容；
- 只导出 WP-02 读面所需的最小类型/builder/validator；
- `FeatureOpCommand` 等写侧信封仍保持 internal/test-only，除非后续单独批准；
- backend 先实现 default-off/`history/read-disabled` 外壳，不得伪造
  legacyRows/canonical rows/base；
- 1.91 握手：backend 先发，1.91 web 不能连 1.90 backend；
- 不改变 v1 默认、不启用任何 v2 能力。

## 3. 效力边界

- 本记录是 Owner 方向/范围批准；CCB/ARB 的版本/契约登记仍须独立出具。
- 不批准 S2-01..06、S7、C+ AIRR 或任何 Draft/Pending 文档整体。
- 不授权 AF-2 之外的 feature 广度/产品启用。
- 本记录不替代 freeze/bundle 机械更新与测试证据。

## 4. 不宣称

- 不宣称正式 contract freeze、接口冻结、实现完成或证据。
- 不宣称 `getHistoryTree`/read DTO 已产品可用/已导出/已接 backend。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
