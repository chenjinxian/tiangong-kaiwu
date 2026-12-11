# AF-2 后续完成 Owner 指令（2026-12-11）

> **状态：Owner directive（2026-12-11）。不是 CCB/ARB 签字、不是 Gate/Stage/
> release 结论、不是产品启用、不是能力 full。**
>
> Owner 2026-12-11 再次指示“全部批准，继续完成全部任务”。本文件把该指令
> 解释并记录为：批准**已完成架构冻结后的剩余 typed-rows/一致性完成项**，
> 以 **default-off / test-only** 方式继续；**产品启用、发布、回填/迁移**
> 仍须各自 Gate/HITL/发布条件，不因本指令跳过。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 批准范围（default-off / test-only）

1. **shared 1.92 additive sketch owner/ports/input 边**：为 canonical
   sketch 行定义 owner（`SketchId` 方向）、sketch 输出端口与
   feature→sketch 输入边；additive、default off、无迁移；先 AIRR/CCB
   （Owner-directed，正式签字按流程）。
2. **variable canonical 行与多输出**：先 AIRR/设计；实现仅 default-off/
   test-only；多输出求值器不在本波硬塞进现有单输出链。
3. **R2 精确版本门**：设计/实现防止 1.91+ 新 DTO/字段到达旧客户端的精确
   保护；default off/可观测，不改旧方法语义。
4. **mixed canonical+legacy 与 feature 插入 undo/redo 真栈证据**：在隔离
   真栈补齐；不改产品默认。
5. **回填/迁移**：只做 HITL 方案/工具设计；不在本指令内执行破坏性迁移。
6. **产品启用/发布就绪**：只做 readiness 材料与证据；实际启用/发布仍需
   Gate/Release Owner 条件。

## 2. 明确不因本指令改变

- 不改变 v1 默认、不改变 `getHistoryTree`/`HISTORY_TREE_READ_MODE=off` 默认、
  不启用 typed rows 产品面。
- 不跳过 G0/G1/G2/Stage 1；不宣称 release/manifest/digest/provenance。
- 不执行回填/迁移；不删除/改写历史数据。
- 不伪造 CCB/ARB 签字；新条目先按 Owner-directed/Proposed 登记，正式签署
  按流程记录（单人项目例外继续单独登记）。
- 不把 E1/E2 冒充 E3/E4 证据；不把私有仓报告值写成公共仓可复现。

## 3. 执行顺序（建议）

1. shared 1.92 sketch owner/ports AIRR + CCB 受理（Proposed/Owner-directed）。
2. shared additive 类型/validator/测试（default off、internal/test-only）。
3. 私有 backend 映射/投影扩展（default off、无回填）与真栈证据。
4. R2 精确版本门 AIRR/实现（default off）。
5. mixed/undo 真栈证据补齐；variable/多输出另行 AIRR。
6. 产品启用/发布 readiness 汇总（不执行）。

---

*AF-2 后续完成 Owner 指令（2026-12-11）；仅 default-off/test-only 范围；
不替代 CCB/ARB/Gate/Release；未 commit/push；Gate 不变。*
