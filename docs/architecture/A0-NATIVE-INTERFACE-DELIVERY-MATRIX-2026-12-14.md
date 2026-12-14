# A0 Native 接口交付矩阵（X-002 登记，2026-12-14）

> **状态：A0 工程侧交付（E0/E1）；非冻结 / 非交付 / 非发布 / 非法律意见。**
> 日期：2026-12-14；槽位：A0（共同 Owner：A0+N1）；关联 taskId：X-002（registry `phase1Status:"listed-blocked"`）。
> 证据等级：E0/E1（治理登记 + 公开源只读核对）。本文**未执行**构建、ctest、真栈 e2e、发布或 native 产物核验。
> 结论先行：**Native 接口未冻结**；`SolidKernel` 116 exports / PSBRep 39 ops / `interfaceVersion 2` 是
> checked-in 源码基线，不是发布产物或全链路验收；provenance pin **未闭合**（S5 原文 "MISSING / 不可信"）；
> X-07 仍 open；ACIS 许可依赖 X-005——**Legal 未确认；本文件是工程侧处置，不是法律意见，不构成授权**。

---

## 1. 目的与边界

本文把 X-002（Native 接口/SolidKernel/op 契约/native 交付）的公开事实、消费门禁、交付与
provenance 要求、native→backend 配对规则和未闭合项集中登记为一份 A0 治理工件。

**本文做**：

- 逐字登记公开仓可核对的事实（版本、op 数、握手、门禁、provenance 要求）；
- 明确规则与缺口，作为后续 ADR/CCB/发布配对的输入；
- 标注每一项的证据等级与来源文件:行。

**本文不做（边界）**：

| 不做 | 说明 |
|---|---|
| 接口冻结 | 本文是登记，不是冻结；冻结需对应 ADR/CCB/ARB 与证据门（见 `docs/architecture/INTERFACE-FREEZE-MATRIX.md:56-70` §2.4）。 |
| native 交付/发布 | 不生成 pin、digest、provenance、产物或发布候选；不改变任何构建。 |
| 构建/测试 | 未运行 ctest、addon smoke、真栈 e2e、`rush build` 或任何生成器。 |
| 私有仓内容 | 不复述私有源码路径、私有 commit、native 构建证据、密钥；公开仓只引用公开可定位事实。 |
| 许可结论 | ACIS/内核许可结论须 Legal 书面确认；本文不提供法律意见、不构成授权。 |

---

## 2. 基线表（公开事实）

| 项 | 登记值/状态 | 性质 | 来源 |
|---|---|---|---|
| SolidKernel 导出 | **116 exports** | native 源码基线（登记值；私有头文件内容不在公开仓展开） | `docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md:13` |
| PSBRep 操作数 | **39 ops**（op id 0–38） | checked-in 基线 | `docs/architecture/INTERFACE-FREEZE-MATRIX.md:40`；`luban-cad/packages/editor/backend/src/NativeInterfaceContract.generated.ts:15-16,23-63` |
| PSBRep `interfaceVersion` | **2** | checked-in 基线 | 同上；`itwinjs-core/core/backend/src/internal/PSBRepRuntime.ts:31` |
| op38 | `MeasureFaceMassProperties`（value 38） | 2026-12-10 additive；既有 op id/语义不变 | `NativeInterfaceContract.generated.ts:62`；`INTERFACE-FREEZE-MATRIX.md:40` |
| 旧 2/38 addon | 被**精确操作数（39）握手拒绝** | 运行时握手行为 | `INTERFACE-FREEZE-MATRIX.md:40`（"旧 2/38 addon 被精确操作数握手拒绝"） |
| checked-in 基线 vs 加载 addon | 基线是编译期纵深防御；**加载的 addon 由运行时握手校验** | 两层校验，缺一不可 | `NativeInterfaceContract.ts:25-39,62-69`；`NativeInterfaceContract.generated.ts:10-12` |
| 握手导出 | `getPSBRepInterfaceVersion` / `getPSBRepOperationCount` / `isPSBRepCompatible` | addon 只读 getter；仅 PSBRep 构建存在，缺失即消费方 fail-closed | `INTERFACE-FREEZE-MATRIX.md:40`；`itwinjs-core/core/backend/src/internal/NativePlatform.ts:16-27` |
| op 追加语义 | 末尾追加 op 为 additive，仅提高精确 opCount，版本仍为 2；改动/删除既有 op id 或语义必须 bump 版本 | 契约规则 | `PSBRepRuntime.ts:25-28` |
| 源码 ctest 登记 | native 116 exports / 39 ops ctest PASS（PSBRepGeometryTest 43/43、BRepCoreTest 358/358），public core baseline 已更新为 2/39 | 历史登记；**本文未执行** | `INTERFACE-FREEZE-MATRIX.md:40` |
| 下游回归 | "mocha/tsc 执行待下游 2/39 addon 重建回归" | **未执行**；不得写成全绿 | `INTERFACE-FREEZE-MATRIX.md:40` |
| 已部署 addon 历史 | 2026-12-06 workspace 与 `dist-backend` 为 rebuilt **2/38** addon；`dist-backend` 是 dev-build overlay，**不是发布产物** | dev 环境事实，不是发布证据 | `INTERFACE-FREEZE-MATRIX.md:40,103-104`；`docs/architecture/EXCEPTIONS.md:16` |

> 口径：116/39/2 是**源码/基线**事实；"2/39 已全绿或已发布"不在本文登记范围，且与当前证据不符（见 §6）。

---

## 3. 消费与门禁

### 3.1 编译期 + 运行时（editor）

| 门禁 | 行为 | 来源 |
|---|---|---|
| 编译期 enum ↔ baseline | `validateOperationTypeAgainstBaseline` 校验公开 `OperationType` 枚举与 2/39 checked-in 基线逐项一致；不一致抛稳定错误 | `NativeInterfaceContract.ts:25-76`；`NativeInterfaceContract.generated.ts:15-16` |
| 运行时握手 | `assertPSBRepRuntimeHandshakeMatchesBaseline` 在 `SolidModelingCommand.onStart` 与首个 native dispatch 前调用；缺失 API、非数字、getter 抛错、版本/opCount 不匹配、`isPSBRepCompatible(baseline)!==true` → `blocked-unknown-capability` | `NativeInterfaceContract.ts:90-121`；`INTERFACE-FREEZE-MATRIX.md:40` |
| 失败语义 | 抛错发生在 native dispatch 之前，**零 native op** | 同上 |

### 3.2 core public op 与非 op BRep 入口

| 入口组 | 门禁 | 来源 |
|---|---|---|
| `IModelDb.createBRepGeometry`（op6） | `blocked-license`（Thicken 等未授权能力） | `INTERFACE-FREEZE-MATRIX.md:43` |
| `IModelDb.elementGeometryCacheOperation` | op16 → `blocked-license`；op22 edge-only（face → `blocked-kernel`）；基线外 → `blocked-unknown-capability`；native 前一次性 null-prototype 快照 + 运行时握手 | `INTERFACE-FREEZE-MATRIX.md:43` |
| 非 op BRep 入口（N7-FIX） | `getMassProperties`/`elementGeometryRequest`/`updateElementGeometryCache`/`generateElementGraphics` 在 native 前握手；`elementGeometryRequest` 先一次性 plain-data 快照，仅 own enumerable data `skipBReps=true` 走非 BRep 路径 | `INTERFACE-FREEZE-MATRIX.md:40,43`；`docs/architecture/EXCEPTIONS.md:16` |
| 其余非 op 入口（N7-FIX3） | `requestSnap`/`getGeometryContainment`/`exportGraphics(+Async)`/`exportPartGraphics(+Async)`/`simplifyElementGeometry`/`tiles.requestTileContent`/RPC-only `generateElementMeshes`/`ElementGraphics.ts` helper 前置同一握手；失败稳定 `blocked-unknown-capability` 且零 native | `docs/architecture/EXCEPTIONS.md:16` |
| public write/restore（X-07 切片） | `EditTxn.insertElement`/`updateElement` 与 `GeometricElement3d`/`GeometricElement2d`/`GeometryPart` serialize/deserialize native convert 边界前置握手；binary `geometryStream` 写入按 BRep 歧义 fail-closed；`inlineGeometryParts` 无条件握手 | `docs/architecture/EXCEPTIONS.md:16` |

### 3.3 稳定错误码

| 错误码 | 语义 | 来源 |
|---|---|---|
| `blocked-license` | 未授权 ACIS/内核能力（如 Thicken、op6/op16） | `INTERFACE-FREEZE-MATRIX.md:41,43` |
| `blocked-kernel` | 内核未实现/能力边界（如 op22 face） | `INTERFACE-FREEZE-MATRIX.md:41,43` |
| `blocked-unknown-capability` | 握手缺失/漂移/未知 op 等，失败零 native op | `INTERFACE-FREEZE-MATRIX.md:40,41,43` |

> 规则：新增/改名 native 能力或消费入口时，必须复用上述稳定码并同 PR 更新策略/证据；
> 不得引入第二套错误族，也不得在 UI/editor 包装层假放行（`INTERFACE-FREEZE-MATRIX.md:41,43`）。

---

## 4. 交付与 provenance

### 4.1 交付配对规则（公开侧）

1. **C++ 接口与 `NativeLibrary.ts` 同 PR**；公共 core-common 基线与私有 native/backend 同批；
   下游 core/editor/backend 回归（`INTERFACE-FREEZE-MATRIX.md:39`）。
2. **版本/opCount/TS enum/manifest/ctest 同步**；部署 addon 必须核对源码与加载二进制的
   2/38 vs 2/39 差异（`docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md:47,96`）。
3. **stale-addon pin**：必须给出 pinned native commit/Delivery 与 `using dev build from` 横幅；
   **无 pin 不声明 target**（`INTERFACE-FREEZE-MATRIX.md:39`）。
4. **不得用 TS 侧基线冒充 native 运行时版本**；基线/握手变更须重生成
   `NativeInterfaceContract.generated.ts`/core baseline，补 ADR、native ctest 与下游回归
   （`INTERFACE-FREEZE-MATRIX.md:40`）。
5. 公开仓不写私有源码路径、私有 commit、native 构建证据或密钥（P0-07/P0-08；
   `docs/architecture/INTERFACE-FREEZE-MATRIX.md:6-7`）。

### 4.2 provenance 要求（发布级）

| 要求 | 原文/字段 | 来源 |
|---|---|---|
| 必须输入 | 产物内 `provenance.public.json`（旧产物回退 `native-provenance.json`）的实际文件 SHA-256；必须来自 pin 的 native 构建；公开记录不得含宿主路径/私有仓 commit | `docs/RELEASE-CHECKLIST.md:27` |
| manifest 字段 | `nativeProvenance{path,sha256}`：schema 可选；发布策略 `--require-native-provenance` 在携带 native/backend 产物时必填 | `docs/architecture/release-manifest.schema.json:80-100` |
| 发布环境核对 | `nativeProvenance` 文件 SHA-256、握手 `interfaceVersion/opCount`、文件不得含宿主绝对路径/私有 commit；X-07 残余须在发布记录中如实披露；native 构建细节留在受控区 | `docs/architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:161-164` |
| 工具边界 | `verify-files` 只证明本地文件字节与 SHA-256 一致，不证明 registry digest/签名/SBOM 语义 | 同文件 §5.2 |

### 4.3 当前 provenance 事实

| 事实 | 登记 | 来源 |
|---|---|---|
| 公开预览候选 r1a 的 native | dev build（`source=explicit-delivery`、`devBuild=true`），附脱敏公开 provenance；具体哈希/构建细节以该发布记录为准，本文不复述 | `docs/RELEASE-backend-20261214-r1a.md:45-49,66-69` |
| S5 对 native provenance 的判定 | 发布产物清单：`native provenance ... **MISSING / 不可信（VS-0）**` | `docs/architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:59` |
| S5 前置 #4 | `NOT MET`：本地 candidate 使用非发布 native overlay；addon 完整性与其随附 provenance 不一致；VS-0 判定 artifact-mode 证据不可信；X-07 残余仍登记 | `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md:38` |
| canonical pin | **不存在于本登记**；本文不创建 pin，也不把 r1a 的 dev-build provenance 当作发布级 pin | 本文结论；`RELEASE-backend-20261214-r1a.md` 头注"非工业发布，非生产可用" |

> 结论：provenance **要求已登记、schema 字段存在**；**实际 pin/provenance 未闭合**。
> 不得宣称 "provenance 已可信" 或把 dev-build 记录当成发布证据。

---

## 5. native→backend 配对规则

### 5.1 配对维度

| 维度 | 规则 | 来源 |
|---|---|---|
| op 协议 | PSBRep op id/语义/参数按 checked-in 基线；末尾追加 additive、改/删须 bump 版本 | `PSBRepRuntime.ts:25-28` |
| 版本 | `interfaceVersion` 与 opCount 精确匹配；不匹配即 fail-closed | `INTERFACE-FREEZE-MATRIX.md:40` |
| 握手 | 加载 addon 必须暴露三个握手导出；缺失/异常/漂移 → `blocked-unknown-capability` 零 op | `NativePlatform.ts:16-27`；`NativeInterfaceContract.ts:90-121` |
| manifest/TS enum | native manifest、`NativeLibrary.ts`、TS enum、editor baseline 同批同步 | `INTERFACE-FREEZE-MATRIX.md:39,40`；`ADR-FT-07:47` |
| provenance | backend 产物必须携带匹配的 native Delivery/provenance；`nativeProvenance` 在 schema 中可选，发布策略 `--require-native-provenance` 下必填 | `RELEASE-CHECKLIST.md:27`；`release-manifest.schema.json:80-100` |

### 5.2 配对顺序（不可交换）

```text
native op/ABI + manifest/ctest（producer）
→ NativeLibrary.ts / TS enum / 公开 core-common baseline / editor NativeInterfaceContract（同 PR/同批）
→ 私有 backend 消费与产物配对（携带匹配 native Delivery/provenance）
→ 下游 core/editor/backend 回归 + 真栈
```

- 公共 core-common 与私有 native/backend 必须**同批**；不得让 consumer 先合并到未发布的 native 契约上
  （`INTERFACE-FREEZE-MATRIX.md:39`；主仓 `CLAUDE.md` 团队规则）。
- 任何未完成 op/版本/opCount/provenance 配对的 backend 产物**不得作为配对发布消费**；
  加载 addon 握手失败一律 fail-closed、零 native op（`INTERFACE-FREEZE-MATRIX.md:40`）。
- 无 pin 的 stale addon 不得声明 target（`INTERFACE-FREEZE-MATRIX.md:39`）。

### 5.3 配对清单状态

- 公开仓目前**没有**维护中的 native→backend 逐版本配对清单（本登记的事实核对结论；矩阵与派工卡只有原则）。
- 本文登记配对**规则**；配对清单的建立与维护是后续治理工件，未在本文件交付，不构成交付。

---

## 6. 未闭合项

### 6.1 接口状态

- **接口未冻结**：registry X-002 为 `listed-blocked`（`docs/superpowers/specs/phase1-task-registry.json:6693-6715`）；
  ADR-FT-07 是**条件架构批准**（Conditional Approve），其头注与矩阵 §2.4 明确
  "不是接口冻结"（`ADR-FT-07:3-5`；`INTERFACE-FREEZE-MATRIX.md:56-70`）。
- 冻结检查表仍有未勾选项，包括 "部署 addon 2/38 vs 源码 2/39 的差异关闭/登记"
  （`ADR-FT-07:89-97`）。

### 6.2 X-07 残余（按 EXCEPTIONS 现行文本摘要）

`docs/architecture/EXCEPTIONS.md:16`（X-07，Owner Native/架构，失效日期 2027-03-31 季度复核）
登记仍 open 的残余：

1. **真栈 e2e（部分）**：N9C 隔离栈 N3B narrow 真栈 PASS；G3（2026-12-07）完成 N3C 握手正向（rebuilt 2/38）/缺失（pre-handshake addon，零 native BRep 计数）与 N3E editor IPC 门真栈 PASS；仍未做：N3C 未知数值 op、N3D 请求快照负例、getMassProperties/updateElementGeometryCache/generateElementGraphics 三个非 op 入口真栈（`docs/architecture/EXCEPTIONS.md:16`）；
2. **发布产物**：发布 manifest 记录 addon 握手导出与 provenance（尚未完成）；
3. **托管 native CI**（尚未完成；与 X-09 相关）；
4. **官方 Linux addon 无握手导出**：使用新 core 时非 op BRep 入口整体 fail-closed（含 2D），
   仅显式 own enumerable data `skipBReps=true` 快照路径除外；
5. **进程内 `_nativeDb`/`IModelNative.platform` 旁路**（internal symbol，无法由 public API 关闭）；
6. **handler mutation/TOCTOU**：guard 不做 props 快照，其他 key 的 getter 仍可在 guard 之后、
   native 读取之前改写同一 `geom`/builder；
7. **`IModelElementCloneContext.cloneElement`**（native ImportContext）未门控；
8. **raw SQL/ECSQL 与 changeset apply/revert**（数据层恢复）旁路；
9. **自定义 aspect 的 opaque binary 载荷**无法分类；
10. **`BRepData` tag** 仍可经 public TS round-trip 降级。

> X-07 的退出计划要求（原文）：真栈 e2e、发布 manifest 记录 addon 握手导出与 provenance、
> 托管 native CI、进程内 `_nativeDb` 旁路登记为受控残余并以进程边界约束；
> **完成前不得宣称运行时冻结 / S-11 关闭**（`EXCEPTIONS.md:16`）。

### 6.3 其他缺口

| 缺口 | 状态 | 来源 |
|---|---|---|
| provenance pin | **MISSING / 不可信（S5 原文）**；S5 前置 #4 `NOT MET` | `S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:59`；`S5-PREREQ-LEDGER-2026-12-13.md:38` |
| 下游 2/39 addon 重建回归 | 未执行（矩阵原文"待下游重建回归"） | `INTERFACE-FREEZE-MATRIX.md:40` |
| native→backend 配对清单 | 不存在维护中的清单（§5.3） | 本文核对 |
| 许可 | 依赖 X-005（ACIS 模块处置未闭合）；**Legal 未确认**；ACIS 仅 Modeler+Polyhedra，其他能力 fail-closed | `docs/dispatch/2026-12-14/SLOT-A0.md:61-64`；`ADR-FT-07:13,22-34`；`INTERFACE-FREEZE-MATRIX.md:68` |
| native v3 / SolverCore | 未实现、未冻结；v3/SolverCore 详细接口另立 ADR 并在开工前冻结 | `ADR-FT-07:36-47,91-94` |

---

## 7. 不宣称清单

本文**不**宣称：

- Native 接口已冻结、SolidKernel/PSBRep 接口已冻结或可自由变更；
- PSBRep 2/39 已全链路全绿、已发布或已进入生产；
- provenance 已可信、native pin 已建立、发布 manifest 已生成；
- X-07 已关闭或残余已消除；
- ACIS 已获授权、Legal 已确认或 X-005 已关闭；
- native v3/SolverCore 已实现、已批准或已排期；
- 本次运行了构建、ctest、真栈、发布或任何生成器。

---

## 8. 关联任务与验收对照

### 8.1 X-002 验收对照

registry X-002 验收："接口冻结/交付；exact 2/39 握手；provenance"
（`docs/superpowers/specs/phase1-task-registry.json:6704`；状态 `listed-blocked`，共同 Owner A0+N1）。

| 验收点 | 本登记结论（2026-12-14） | 对应章节 |
|---|---|---|
| 接口冻结 | **未达成**：ADR-FT-07 是条件架构批准而非接口冻结；矩阵 §2.4 原文"不是接口/schema 冻结"；registry `listed-blocked` | §2、§6.1 |
| native 交付 | **未交付**：无 canonical native pin、无 native→backend 配对清单、无发布级 native 产物/pin（r1a 仅为 dev-build 公开预览候选）；本文只登记交付/配对规则 | §4、§5、§6 |
| exact 2/39 握手 | **事实已登记**：checked-in 2/39 + 运行时握手 + op38 additive；但下游 2/39 addon 重建回归、真栈与发布产物未执行 → 验收未达成 | §2、§3 |
| provenance | **要求已登记、缺口未闭合**：`nativeProvenance{path,sha256}`（schema 可选；发布策略 `--require-native-provenance` 在携带 native/backend 产物时必填）；S5 判定 MISSING/不可信（VS-0）；r1a 仅为 dev-build 预览候选 | §4、§6.2、§6.3 |

### 8.2 未执行项（必须如实记录）

- 未运行 native ctest / addon smoke / `rush build` / 真栈 e2e；
- 未生成或核验 native pin、digest、provenance 或发布 manifest；
- 未核验官方 Linux addon；
- 未修改任何 native/backend/shared/web 文件（本文为 docs-only）；
- 未运行 git（实现子代理未运行 git；提交由控制者统一完成）；未 push/未发布。

### 8.3 事实来源索引

- `docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`（§2 行 39–43；§3 风险 2，行 95–120）
- `docs/architecture/EXCEPTIONS.md`（X-07 行 16）
- `docs/RELEASE-CHECKLIST.md`（§0.1 行 27）
- `docs/architecture/release-manifest.schema.json`（`nativeProvenance` 行 80–100）
- `docs/architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md`（§3 行 59；§5.3 行 154–165）
- `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md`（#4 行 38）
- `docs/RELEASE-backend-20261214-r1a.md`
- `docs/dispatch/2026-12-14/SLOT-A0.md`（§7 行 61–64）
- `docs/superpowers/specs/phase1-task-registry.json`（X-002 行 6693–6715）
- `luban-cad/packages/editor/backend/src/{NativeInterfaceContract.generated.ts,NativeInterfaceContract.ts}`
- `itwinjs-core/core/backend/src/internal/{PSBRepRuntime.ts,NativePlatform.ts}`
