# AF-2 架构一致性实现 AIRR（Architecture Conformance Implementation）

> **状态：Owner 授权的 AF-2 开工记录（2026-12-11，test-only/默认 off）。**
> 本文件不是产品启用、不是接口冻结、不是 CCB/ARB 签收、不是证据、不是
> Gate/Stage/release 变化。Owner 原始指令（逐字）：
> **“那就正式开始吧，使用子代理模式全力工作”**
>
> 本文件只覆盖 **AF-2 第一波：shared 内部架构一致性模块**。backend read RPC、
> web 产品接线、true-stack e2e 与产品启用必须另行推进与取证。
>
> 依据：
> - `AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`（设计冻结 R1）
> - `AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
> - `AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
> - `AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
> - `AF-1-THREE-ITEM-OWNER-SIGNOFF-2026-12-11.md`
> - 现有 shared `history-contract.ts` / `history-schema.ts` /
>   `history-ports.ts` / `history-preview.ts` / `feature.ts` /
>   `output-revision.ts`
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 1. 目标

用最小、可回滚的 shared 内部模块，把设计基线 R1 的三条读契约落成可执行
代码与单元测试：

1. **历史树读面**（WP-02）：`HistoryTreeReadResultV1` 及 canonical/legacy/
   deferred/base/display 投影的严格解析与校验；
2. **端口读面**（WP-03）：`FeaturePortReadV1`/ref 映射与 role/cardinality/
   revision 域校验；
3. **FeatureOp 命令信封**（WP-06）：`FeatureOpCommandV1`/组命令的严格解析、
   baseHistory 统一型、idempotency/actor 边界校验。

本波**不**接 RPC、不导出 `modeling/index.ts`、不改 `interfaceVersion`、
不改 backend/web、不改任何 flag 或产品默认。

## 2. 复用矩阵（先查后写）

| 需求 | 复用 | 决策 |
|---|---|---|
| canonical row/ref/状态 | `history-contract.ts` | 复用，不复制第二套 |
| typed tree rows/ports | `history-schema.ts`/`history-ports.ts` | 复用；新模块只做 read DTO 包装/校验 |
| plan/receipt/base | `history-preview.ts` | 复用语义；不在本波接 preview RPC |
| revision 域 | `output-revision.ts` | 复用正整数字段/parser |
| feature definition/ports | `feature.ts` | 复用定义层类型；不新建第三套 |
| legacy tree | `FeatureTreeEntry` | 只做 legacy 投影边界，不改 RPC |

禁止：新执行器、新树/ports/undo/表单权威；第二套 canonical `OutputRef`；
area/index/nearest 回退；读路径写设计/几何/ID/journal/undo。

## 3. 跨仓影响

| 仓/层 | 本波影响 | 说明 |
|---|---|---|
| shared | 新增内部模块 + 测试 | 不导出、不 bump `interfaceVersion`、不改 freeze/bundle |
| backend（私有） | 无 | 后续另立读 RPC/AIRR |
| web | 无 | 后续 default-off 读侧接线 |
| editor/viewer/itwinjs-core/native | 无 | 不涉及 |
| hub/storage | 无 | 不涉及 |

## 4. 测试与证据

- 单元/契约：严格 parse/unknown-key/重复 ID/单生产者/legacy 歧义/base
  统一/digest 域/失败零结果；覆盖正例与负例。
- 类型检查/构建：shared tsc/vitest。
- true-stack/backend/web：本波不做；后续另立 wave。
- 本波产出的测试**不是**产品证据、不是 W0 accepted、不是能力 full。

## 5. 回滚

- 新模块默认 internal、无导出、无 RPC；回滚=删除模块/测试，不影响现有
  产品路径。
- 不迁移数据、不改 schema/版本、不改 flag；无旧库影响。
- 若后续导出/接 RPC，必须另立 AIRR/ADR + CCB + 双端发布/回滚方案。

## 6. 非目标

- 不实现 feature 广度、不做多输出执行、不改 preview/commit/undo 产品路径。
- 不接 backend/web、不发 RPC、不建 UI。
- 不改变 v1 默认、不启用 v2、不宣称 1:1/产品可用。
- 不关闭任何审计/CCB/ARB/S7/C+ AIRR 正式项。

## 7. 不宣称

- 本文件不是接口冻结、不是 AIRR/ADR 正式批准、不是 CCB/ARB 签收、不是
  实现完成/证据、不是 Gate/Stage/release 变化。
- 不宣称 architecture conformance 已通过 true-stack；只允许 shared 内部
  模块/单测。
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
  未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
