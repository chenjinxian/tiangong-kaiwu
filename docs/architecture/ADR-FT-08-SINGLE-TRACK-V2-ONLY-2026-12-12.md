# ADR-FT-08 单轨收敛：SketchDesign v2-only 与 RPC 1.92 下限（2026-12-12）

> **状态：Owner 决策已记录（2026-12-12）；CCB-20261212-002；单人项目例外 X-40。**
> 本 ADR 是产品路线与清理决策，**不是 wire/schema 冻结、不是接口冻结、不是实现完成、
> 不是证据、不是发布、不是能力 `supported/full`**。V1 wire 面的删除仍须 paired backend
> 发布 + 单独的 breaking/major 决策（见 D-FT08-02）。
>
> 关联：
> - Owner 指令：`OWNER-APPROVAL-2026-12-12.md` §10
> - 例外：`EXCEPTIONS.md` X-40（单人签署）、X-41（P0-06 旧文档只读/不迁移）
> - CCB：`CONTRACT-CHANGE-BOARD.md` `CCB-20261212-002`
> - 冻结矩阵：`INTERFACE-FREEZE-MATRIX.md` §2.4
> - 目标架构：`TECHNICAL-ARCHITECTURE-2026-12-12.md`、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md`
> - 被修订：[`ADR-FT-04-FEATURE-LAYER-QUERY-MANIFEST-2026-12-12.md`](./ADR-FT-04-FEATURE-LAYER-QUERY-MANIFEST-2026-12-12.md)、[`ADR-FT-05-COMMAND-UNDO-VERSION-2026-12-12.md`](./ADR-FT-05-COMMAND-UNDO-VERSION-2026-12-12.md)

---

## 1. 背景（事实）

1. 当前产品默认仍是 **v1 草图写路径**（`insertSketch`/`updateSketch`/`updateSketchConstraint`）；
   SketchDesign v2 是默认关闭、部分完成的旁路：仅 6/14 实体可写，Offset/Fillet/
   Chamfer/Slot/Pierce/Use/剪贴板/DXF 无 v2 写路径，外部引用只读，
   solver/output/undo/feature-consume 均 default-off。
2. RPC 源码是 **1.92.0**；公开 MS 产物是 1.85.0、本地候选 1.86.0。1.92 web 对旧
   backend 被 iTwin 握手与 `verify-stack` fail-closed；backend 源码在私有仓，公共仓
   不能单独完成配对。
3. V1/V2 命令信封（`feature-op-command.ts`）是 shared 内部测试件，不导出、不上 wire；
   wire 实际传输是裸 `FeatureOp[]`。V2 信封目前只在 ADR/架构文档中。
4. 现有治理（FT-04/FT-05、v1-freeze、AIRR Track A、P-18 A）明确保留 v1 产品路径与
   V1 兼容面；Owner 2026-12-12 指令要求改为**单轨最新路线**。

## 2. 决策

| ID | 决策 |
|---|---|
| **D-FT08-01** | **唯一产品路线 = SketchDesign v2 + 当前 FeatureOp/history 契约。** 产品不再提供 v1/v2 双路线、双默认或影子开关作为可选路径；v1 只作为旧数据只读适配（保留至退役/迁移 ADR）与待退役的 wire 兼容面存在。 |
| **D-FT08-02** | **RPC 兼容下限 = 1.92.0。** 只支持与当前源码配对的 MS；<1.92 产物不受支持；移除 `1.92 backend 可服务旧 web` 一类兼容承诺。**V1 wire 方法/FeatureOp/字段不在 1.92 内删除**；删除属于 breaking，必须 paired backend + major 或登记的兼容窗口（见 §5 S5）。 |
| **D-FT08-03** | **v1 草图写路径关闭**：新文档只创建 v2 design；v1 草图写、v1 整体覆写 op 的产品入口 fail-closed（稳定码），不得静默回退。**旧 v1 文档保持只读可打开**（legacy read adapter），不得写入、不得双写。不迁移、不回填（P-18 A 保持；P0-06 例外 X-41）。Part Studio 的 rename/delete（容纳元数据，不改 params/几何）不在模型只读承诺内。 |
| **D-FT08-04** | **无 v2 写路径的工具不保留 v1 回退**：Offset/Fillet/Chamfer/Slot/Pierce/Use/剪贴板/DXF 等按切片补齐 v2 前，工具入口 unregister 或显式 fail-closed；能力账本相应降级，不得写 `supported/full`。 |
| **D-FT08-05** | **特征消费单轨**：新特征只消费 v2 sketch output/region。**S3 在 web 端接线 v2 output/region 消费（无 v1 回退）；backend 的 output/solver/undo/feature-consume gate 启用、产品化与证据归 S4。** 后端 gates 未开时 web fail-closed；未配对前不得宣称闭环。 |
| **D-FT08-06** | **backend 配对与顺序**：私有 `luban-backend` 必须按 1.92+ 与 v2 gates 重建/发布，先 backend 后 web；公共仓只改生产者契约与 web/查看器；跨仓删除走 X 接口/CCB。 |
| **D-FT08-07** | **清理单轨代码**：删除 shared 内部 V1 命令信封及其测试，V2 设计成为唯一命令信封设计（无 V1/V2 后缀）；按清单删除安全死代码（§5.1）。v1 wire 方法与 freeze 门作为**待退役面**保留，删除须走 S5；**legacy read adapter 保留至旧文档退役/迁移 ADR，S5 不删除读路径**。 |
| **D-FT08-08** | **治理**：本 ADR 取代 FT-04/FT-05 中“v1 产品默认/双轨/V1 内部信封保留”的路线含义；**不取代**旧数据只读兼容、wire 兼容与回滚要求。freeze 清单的 v1 集合在删除切片中按评审后的 `--update` 更新，CI 不得跑 `--update`。 |

## 3. “v2-only”的准确边界

| 面 | 决策后状态 |
|---|---|
| 新建/编辑草图 | 只走 v2（createSketchV2/applySketchEdit）；v1 写入口关闭 |
| 旧 v1 文档 | 可读（legacy adapter 保留至旧文档退役/迁移 ADR）、**不可写**；无迁移/回填；fail-closed 稳定码 |
| v1 RPC 方法/FeatureOp | **保留在 wire 契约**，直到 paired backend 的 breaking 删除切片；产品不再调用 |
| v1 read DTO（getSketch 等） | 仅旧数据只读；不得成为新写路径或第二权威 |
| 特征消费 | S3 在 web 端接线 v2 output/region（无 v1 回退；后端 gate 未开时 fail-closed）；S4 完成后端启用/证据；v1 regions 不再产生新消费 |
| 命令信封 | 只有一套（原 V2 设计），无 V1/V2 命名 |
| 工具 | v2 有写路径的保留；无 v2 路径的禁用/fail-closed，逐项补齐 |
| 渲染/选择/undo | v2 design-nominal 渲染、v2 selection、单 undo 组；输出 undo 未定前不得宣称 |
| 测试 | 产品级 UI/e2e 改为 v2；RPC 级旧 fixture 测试可暂时保留为 **legacy wire 回归**，须显式标注，不得当作产品路线证据 |

## 4. 后果与风险（已接受的代价）

1. **旧 v1 文档不可编辑**：只读打开；无迁移/回填；Owner 已接受（X-41）。这是 P0-06 的
   登记例外，不是“兼容已修复”。
2. **能力回退**：无 v2 写路径的工具在补齐前不可用；能力账本按实际降级，不得隐藏。
3. **真栈不可验证**：公开产物 1.85/本地 1.86 与 1.92 不配对；v2 backend gates 默认 off。
   S3/S4 只能给出静态/单元证据；E2/E3 必须等 paired backend，且由独立 runner 签收。
4. **测试迁移量大**：143 个 e2e 文件引用 legacy sketch ops；38 个单测文件（2026-12-12 调研 grep 计数，非证据）；UI 级 v1 形状断言必须
   改写或退役，RPC 级旧 fixture 可作为 legacy wire 回归保留。
5. **rollback**：产品路线回滚需要恢复 v1 默认与 v1 写入口，属于 ADR/CCB 级操作；S2/S3
   的独立 flag 或构建开关只能作为**开发期回滚**，不得作为产品双轨承诺。
6. **major 删除未决**：V1 wire 删除是 breaking；在本 ADR 下仅登记为 S5，不在 1.92 内
   执行，也不得用“已升级到最新”掩盖 wire 方法仍在的事实。

## 5. 切片与门

| 切片 | 内容 | 门/证据 |
|---|---|---|
| **S1 治理（本 ADR）** | Owner 记录、CCB/X-40/X-41、冻结矩阵/README 口径 | 文档评审；不改代码 |
| **S2a 内部信封** | 删除内部 V1 命令信封/测试；V2 信封成为唯一设计 | shared build/test、freeze/bundle 检查；E1；不宣称 wire 变更 |
| **S2b 死代码** | 按 §5.1 清单删除 8 组安全死代码（逐文件引用审计） 无产品 import；调用图/测试/fixture 审计；过期注释/文档注记同 PR 更新；仅文档引用可移出或登记说明；不混生成物；E1 |
| **S2c OpenAPI** | 重新生成 `docs/api-specs/luban-rpc.json`（独立提交，不与删除混批） | `gen:openapi` 输出与当前 1.92 源一致；review diff |
| **S3 v2-only 产品路线** | 硬切 v2 **create/edit**；web 端接线 v2 output/region 消费（无 v1 回退）；移除 v1 写 UI 分支；旧 v1 文档全文档只读（variables/feature ops/rename/sketch 写均 fail-closed）；无 v2 路径工具禁用/fail-closed；`vs0-v1-loop.spec.ts` 作为 v1-only 基线重写/退役；**backend output/solver/undo/feature-consume 的启用与证据归 S4** | 独立 AIRR；typecheck/lint/unit；真栈未执行须写“未执行”；能力账本降级 |
| **S4 v2 补齐** | Offset/Fillet/Chamfer/Slot/Pierce/Use/剪贴板/DXF；实体补齐 ellipse/ellipticalArc/bezier/regularPolygon/rectangle/text/image/polyline（14/14）；外部引用；solver/output/undo/feature-consume 的 backend 启用、产品化与证据 | 每工具 AIRR + 单元/契约；真栈按 paired backend；output/undo 完成前不得宣称 v2-only 读/消费闭环 |
| **S5 配对与退役** | backend 1.92+ 发布；删除 V1 **wire** 方法/FeatureOps/deprecated 字段/LubanRpcInterface；freeze 评审更新。**legacy read adapter 不在此切片删除**；旧文档退役/迁移另立 ADR | breaking major 或登记窗口；E2/E3；release owner |
| **S6 证据** | VS-C0/SK/EX/TR/PS 与 v2 路线证据 | 独立 runner/QA；不得自证 |

**开工门**：S2 可在本 ADR 下开工，但每个删除文件必须先完成调用图/测试/fixture 引用审计并记录在 PR；
S3 另立 AIRR（复用矩阵/跨仓影响/测试/回滚）后开工；S4 每工具独立 AIRR；S5 需 paired backend 与 breaking/CCB。

### 5.1 S2b 删除清单（2026-12-12 调研；逐文件审计后才可删）

| 组 | 文件 | 审计要求 |
|---|---|---|
| 1 | `luban-cad/apps/web/demo-full-flow.cjs`、`demo-no-store-check.cjs`、`demo-visual-check.cjs` | 仅互相引用；无 package/CI/README 引用 |
| 2 | `luban-cad/scripts/test-webhook-signature.js` | 全仓 0 引用 |
| 3 | `luban-cad/packages/editor/verify-config.sh` | 仅历史文档提及；无脚本/CI 调用 |
| 4 | `luban-cad/apps/web/src/clients/auth/LubanAuthorizationClient.ts` + 自身测试 | 唯一引用是自身测试；无产品 import |
| 5 | `luban-cad/apps/web/src/modules/part-studio/hooks/useEditorKeyboard.ts` + 测试 | 唯一引用是自身测试；仅剩过期注释 |
| 6 | `.../part-studio/components/DisplaySettingsPanel.tsx` + CSS + 测试 | 未挂载；无产品 import；`ViewCube.tsx:12`/`useDisplaySettings.ts:5` 仅为注释，同 PR 更新 |
| 7 | `.../part-studio/dialogs/PushChangesetDialog.tsx` + CSS + 测试 | 无产品 import；保存/推送按钮已移除 |
| 8 | `luban-cad/apps/web/e2e/examples/sample-assignment.spec.ts` | `LEGACY`；仅 `EXAMPLE_UI_LEGACY=1` 运行；验收由 `sample-assignment-scenario.spec.ts` 承担 |

审计记录：删除前检查 import/调用图/测试/fixture；无产品 import；过期注释/文档注记在同 PR 更新；
仅历史文档引用可移出本切片或登记为历史引用。删除不得与 OpenAPI 重新生成混在同一提交。

## 6. 与既有 ADR/冻结的关系

1. **FT-04**：D-FT04-07“v2 是新文档唯一权威、legacy 只读”与本文一致；本文进一步把
   **产品路线**切为 v2-only，并明确无 v2 工具不得回退 v1。旧数据只读兼容保留。
2. **FT-05**：D-FT05-01/D-FT05-02 的“V1 原样保留为兼容/内部 metadata、V2 才能携带
   payload”在**wire 面**继续有效到 S5；其**内部命令信封**的 V1 保留被本文 D-FT08-07
   取代（删除 test-only V1 信封）。
3. **FT-03/FT-06**：单输出/legacy body 读取与 BIS 底座不变；本文不改变 VS-BIS/VS-PS
   门。
4. **v1-freeze**：在 S2/S3 删除工具/UI 分支时按评审后的 manifest 更新；S3 的
   `twistExtrude` 修正由 CCB-20261212-002/X-40 记录（1.89.0 已存在能力，非新增），
   与工具集删除无关；wire v1 方法集合在 S5 前仍保留并继续受冻结门保护。
5. **P-18 A**：不迁移/不回填保持；本文的“旧文档只读”是该决定的产品化，不是迁移承诺。
6. **握手兼容 vs 产品支持**：iTwin 的 `backend.minor >= frontend.minor` 握手方向仍是 wire 机制事实；
   本文的 **1.92 下限是产品支持政策**。`LATEST-TECHNICAL-ARCHITECTURE-2026-12-11.md`、
   `AIRR-FEATURE-TREE-VERTICAL-SLICE-2026-12-11.md`、`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`
   与 `CONTRACT-CHANGE-BOARD.md` 中“1.92 backend 可服务旧 web”的表述只描述握手机制，不构成本项目
   对旧 web/旧产物的支持承诺；支持政策以本文为准。

> **2026-12-12 S3 范围澄清（独立复核后）**：S3 的“web 端接线 v2 output/region”
> 不等于 S4 的产品化/证据；后端 `SKETCH_V2_OUTPUT_*`/`SKETCH_V2_FEATURE_CONSUME`/
> solver/undo gate 未开启时，web 必须 fail-closed，不得回退 v1。旧 v1 文档的只读是
> **全文档级**（variables/feature ops/rename/sketch 写），不只草图写门。

## 7. 不宣称

- 不宣称 v2 已完成、v2-only 已可运行、旧文档已迁移或特征闭环已通。
- 不宣称 1.92 已冻结/已发布/已配对；wire V1 已删除；接口/schema 已冻结。
- 不宣称任何能力 `supported/full`、Gate 变化、release 或 E2/E3 证据。
- 不包含私有源码/native 证据/密钥；真栈未执行即写“未执行”。
