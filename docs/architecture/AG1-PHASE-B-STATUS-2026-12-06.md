# AG1 Phase B 状态（2026-12-06，shared 契约层 + 2026-12-07 backend resolver/sketch service 第一切片）

> 状态：**additive shared contract/runtime layer implemented；T1-AD 独立复核未发现
> P0/P1（T1-V/T1-AD 的 P2 债务与已批准未冻结的格式决策已登记）；2026-12-07
> 私有 backend 的 document-anchor resolver/preflight/写回重查 StandaloneDb 第一
> 切片（见 §1 B1-QUERY-BACKEND-ANCHOR）、sketch 设计服务 StandaloneDb 第一切片
> （见 §1 B1-SKETCH-BACKEND-SERVICE）、M3 sketch BIS 数据迁移切片（见 §1
> B1-SKETCH-BIS-MIGRATION）与 G7 文档版本维护 + M1 NAMING + M2
> Feature.params 数据迁移 CLI（StandaloneDb-only；见 §1 G7）已实现；G8 本地 web
> 生产镜像与 G9 回归已记录（§1 G8/G9）。not product
> integration, not RPC wiring, not release/Gate evidence.**
> **2026-12-06 Owner 批准**：ADR-MAP-15 与四份 AG1 AIRR（OD-01..OD-05）已获
> Owner chenjinxian 批准（owner-acting，非独立 ARB/Security/Legal）。Phase B
> 实施按 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` **逐域规划/执行**，不得因批准
> 一次性全开；后端契约实现现在可规划，但仍受 schema/migration/ADR、私有仓、Legal、
> clean commit 等门约束。批准不等于格式冻结/实现完成/release/Gate；OD-06 D-I 原
> Pending，**2026-12-06 后续仅部分批准 B0 硬不变量（绝对数值仍 Pending）**。
> **2026-12-06 后续 B0 决策层批准**：B0-NAMING schema/迁移设计 + D-B0-01..08、
> B0-QUERY Q-1/Q-2、B0-SKETCH B0 schema/迁移设计（B0-OD-01）已获 Owner 批准；
> B0-PARAMS 仅 P-1=A 与 ADR-0020 边界修订批准，**P-2..P-8 仍为 B1 实施门**；
> X-05/X-11/S-4/AT-12/NR-008/009/010/conic 仍为 B1 实施门。以上均不改变本文件
> “shared 契约层已实现、产品未接”的边界。
> 本文件只汇总可复核产出与边界；详细契约见 `AG1-SHARED-CONTRACT-MODULES`、
> `AG1-CONTRACT-HARDENING`、`AG1-BIS-SCHEMA-BACKEND-DESIGN`、ADR-MAP-15；
> backend 交接见 `BACKEND-CONTRACT-HANDOFF-2026-12-06.md`。
> **2026-12-07 R1 更新（ADR-MAP-16 DRAFT）**：`LubanFeatureRpcInterface` bump
> **1.88.0**（现有 Feature RPC DTO additive optional v2 字段；不改方法、不新增
> `resolveQuerySpec`；R1 时 backend/web 未接线——后续 R2-BACKEND/R2-WEB 见下）。
> **2026-12-07 R1-FIX**：关闭复核 3 P1 + 关键 P2（opDsl v2 往返、握手语义更正并
> 记录 R2 门、`projectFeatureOp` 接受并复验 v2 声明、新增
> `src/rpc/v2-fields.ts` shared 校验入口）。shared 全量 **47 test files / 1619
> tests PASS**（R2-WEB-FIX 后 1620）；modeling freeze `35b19c43…`（manifest `24875080…`）。
> **2026-12-07 DOCS-CLEAN3 clean bundle**：在 clean commit `0e04e95d…` 上重生成
> `15c234d9…`（`dirty=false`、`dirtyEntryCount=0`；`--mode ci`/`--mode release`
> 均 PASS；2026-12-07 DOCS-FINAL2 复核：已 push（HEAD=origin=06cb818307）、未 release）。此前 DOCS-CLEAN2/R1 clean `36df28a2…`/`745410db…`
> 与 R1-FIX 工作树 dirty `37a9504c…`（source `df1a8c8c…`、`dirtyEntryCount=25`）
> 均为历史。不改变本文件“产品未接”的边界。
> **2026-12-07 DOCS-FINAL2 复核**：branch `stage0b-gate-only-20261202` 的
> `HEAD=origin=06cb818307…`（本地 remote-tracking reflog 记录 push）；bundle
> source `0e04e95d…` 为 HEAD 祖先；`check-contract-freeze` 与
> `check-contract-bundle --mode ci|release` 复跑 PASS。此前“未 push”为生成时点，
> 已被本复核取代；**仍未 release**。实测：shared 47/1620、modeling 34/1236、
> web 200/3223 tests PASS（DOCS-FINAL2 时点；DOCS-FINAL3 最终 202/3272）。
> **2026-12-07 DOCS-FINAL3 复核**：web 最终 **202 files / 3272 tests PASS**
> （WEB-FIX-2 后；build/lint/typecheck:e2e PASS；202/3252 为中间计数，
> 200/3223、198/3212 为历史）；shared 47/1620、modeling 34/1236 不变；契约门
> 不变/PASS。R2-WEB 复核修复（FeatureTree sketch/右键门、trustedBodies、
> fail-closed sketch reads、Hole/CPlane v2、params-write-declaration、paste
> targets、CanvasContextMenu、pattern/split/transform identity gates）已落地；
> 私有 backend 复核修复（NAMING evidence zero-write、preflight stableId count、
> parser own-data、M3 >2 coincident/distance unresolved、malformed externalRefs、
> paramsVersion 0/负值 blocked、多个 SketchDesign aspects blocked、required
> relationships、no workspace fallback、constraint local-int、PartStudioMigration
> reject、pattern/mirror v2 source、delete planning verify、`RpcV2Fields`
> sketchElement、M2 empty rows authority-corrupt、104 preflight empty markerless）
> 已记录。R1 `RAW_OP_KEYS` 缺口关闭（§1）。**2026-12-07 DOCS-X31 收口**：
> X-31 **已关闭**（独立 `check-rpc-validator-freeze` gate 冻结
> `v2-fields.ts` 完整模块 token 流；不改 RPC freeze/bundle）；X-30
> **DECIDED（recreate-only，owner directive 2026-12-07）**：pre-M3 1.0.4
> `SCHEMA_PRE_M3_104_UNSUPPORTED` 保持 fail-closed、不构建 in-place repair；
> X-32 **ACCEPTED RESIDUAL**：`applyLubanCad104Migration` 直接服务调用非跨阶段
> all-or-nothing，仅支持 CLI/staged 路径。X-07 仍 open。无
> release/artifact 1.88/真栈/Gate/Stage 变化。
> **2026-12-07 R2-BACKEND**：私有 backend handler 已消费 1.88 v2 字段——
> `RPC_V2_FIELDS_MODE` 默认 `off` + 客户端能力门（1.88+ 声明）；v2 写在
> off/shadow 与旧客户端 fail-closed，enforce+1.88 通过校验后对未接持久化显式
> unavailable；读投影仅在 enforce+声明 1.88 时输出。**2026-12-07 R2-WEB**：
> apps/web 已只读消费 1.88 optional v2 字段（树/body/sketch/region/edge/face
> refs；缺省 legacy 不变、非法 v2 稳定拒绝、混合版本提示；v2 编辑禁提交）。
> **2026-12-07 R2-WEB-FIX**：统一确认出口 v2 守卫（Enter/右键命令零写）、
> BodyRef v2 mergeScope、单一 trustedBodies、sketch `readSketchOrThrow`、
> store/`canvasSelectionKey` 真实语义、错误 path 与 FeatureTree 代际门；
> web 198 files/3212 tests（R2-WEB-FIX 时点；DOCS-FINAL2 复跑 200/3223；DOCS-FINAL3 最终 202/3272）、shared 47/1620 PASS。不改 RPC 版本/backend/editor/
> native。真栈 e2e、v2 写入/编辑与 paired release 仍未接；不宣称
> RPC/产品/发布/Gate 变化（见 §1 R2-BACKEND / R2-WEB）。

## 1. 已完成

### shared 全量（`src/modeling` 33 modules + entry / 34 test files；当前 R2-WEB-FIX 后 47 files/1620 tests；R1 前 46/1578、R1 时 1587、R1-FIX 后 1619 为历史）

> **2026-12-07 R2-WEB-FIX 后实测（当前值；R1-FIX 时点保留）**：shared **47 files / 1620 tests PASS**
> （`src/modeling` 34 files / **1236 tests**；R1-FIX 新增 32 例：opDsl 14、
> `params-envelope` 3、`src/rpc/v2-fields` 15；R2-WEB-FIX 另加 1 例：
> `validateFaceRefsV2Alignment` legacy faces 非数组 path 带调用方前缀）；`tsc` build PASS；eslint 0/0；
> modeling freeze **33 modules `sha256:35b19c432008b36a3934d56c3821a6d50086cffbb1cedd626fc735d780b4c07a`**
> （manifest 文件 SHA-256 `248750806b5ca3e871cd056d0292f931b4fd1ecdd34dd2cb41e0654bc774d710`）；
> contract bundle 文件 SHA-256 `15c234d96a0e3375cc9351ab97aab3703b1279f2dff5718ca13da17b9cd8e10b`
> （`source.commit=0e04e95d…`、`source.dirty=false`、`dirtyEntryCount=0`；
> `--mode ci`/`--mode release` 均 PASS；已 push（HEAD=origin=06cb818307）、未 release；R1 clean
> `745410db…`/`36df28a2…` 与 R1-FIX 历史 `37a9504c6cc5…`/`dirtyEntryCount=25`）；
> RPC `LubanFeatureRpcInterface` **1.88.0** sourceHash `sha256:b284cad9…` 未变、
> legacy 1.1.0/IPC 1.1.0 未变；capability ledger 文件
> `7a2e856a…`、sourceHash `8145bb57…`（126 行）。**shared 契约层本身不接产品
> 路径；R2-BACKEND/R2-WEB 的局部接线见 §1，均非真栈/Gate 证据。** 下方
> FIX4/R1 等块保留为历史时点。

identity、identity-v2、params、expression-v2、query、query-v2、feature、adapters、
version-gate、naming-service、query-engine、param-eval、feature-executor、
sketch-ir、gs-protocol、mate、config、interop、metadata、security、command、
recipe、agent、assembly、direct-edit、collaboration、pdm、history-contract、
history-storage-mapping、output-revision、params-envelope、reference-target、
workspace。

> 2026-12-06 B1-PARAMS-SHARED 后实测（历史时点；与 ADR-0020 §14.3 记录一致）：
> shared 全量 **44 files / 1431 tests PASS**；`src/modeling` 32 modules / 32 test files /
> **1086 tests**；`identity-v2.test.ts` **51/51 PASS**（B1 切片时为 38/38）；
> `tsc` build PASS；`eslint` 0 errors / 0 warnings。均为 shared 契约自检（纯
> 单元测试），不是生产/真实栈/Gate 证据。`workspace.ts` 为 T1-Y 新增（52
> 初始用例），T1-AB 硬化后 77 例，计入上述 shared 总口径。root export
> **672**、modeling 子入口 **650** exports（dist runtime keys；B1-PARAMS-SHARED
> 新增 6 个 runtime 导出；记录时点数值，不当作冻结基线；B1-NAMING-FIX 时点为
> 666/644，B0 时点为 631/609）。
>
> **2026-12-06 B1-QUERY-FIX2 后实测（历史时点；已被 B1-QUERY-FIX3 与 B1-SKETCH-FIX3 超越）**：shared 全量
> **45 files / 1505 tests PASS**；`src/modeling` 33 modules / 33 test files /
> **1160 tests**（`query-v2.test.ts` B1-QUERY-SHARED 32 例 → B1-QUERY-FIX 46 例
> → B1-QUERY-FIX2 **50 例**；`query.test.ts` 34、`history-contract.test.ts` 50）；
> `tsc` build PASS；`eslint` 0 errors / 0 warnings；root export **710**、
> modeling 子入口 **688**、`query-v2` 模块 **36** runtime exports（dist 计数，
> 记录时点，不是冻结基线；B1-QUERY-FIX2 未新增 runtime 导出）。
> modeling freeze **33 modules** `sha256:85e94ae662c3f743b601142b9ea8718ea785e4ba9e0ad7738673148173bb4b23`
> （manifest `5bba5a853f262b3b31eaae6bcd5a2720b5b2ab184d8d999551abbe66bd8db0f7`）；
> contract bundle `6ab6e7bea00fe6e3ecb36532beae6fa9c8b60fed67eaa4205e3ec57c17573d3d`
> （dirty，`--mode ci` PASS；release 仍被拒）；RPC **1.87.0/1.1.0**、IPC
> **1.1.0** 未变。仍为 shared 契约自检，不是生产/真实栈/Gate 证据。
>
> **2026-12-07 B1-QUERY-FIX3 后实测（历史时点；已被 B1-SKETCH-FIX3 超越）**：shared 全量
> **45 files / 1514 tests PASS**；`src/modeling` 33 files / **1169 tests**
> （`query-v2.test.ts` **54**、`query.test.ts` **35**、`reference-target.test.ts`
> **29**、`history-contract.test.ts` 50）；`tsc` build PASS；eslint 0/0；
> modeling freeze **33 modules**
> `sha256:df621e41ec4e585726840bc5ac5e2485fcffd91e09caabb23e9af63d72899c63`
> （manifest `2d4f7e4c752951ba1725fdc4493bb8743564868fd30c844520e64c533f7e3e91`）；
> contract bundle `b4a343ecae0052dbf855bdbb906c27e28f1af41bc4d9662ee4af6fa0b5561cb3`
> （dirty，`--mode ci` PASS；release 仍被拒）；`check-contract-freeze` PASS
> （RPC **1.87.0/1.1.0**、IPC **1.1.0** 未变）；root/modeling/query-v2 runtime
> exports **710/688/36** 未变。仍为 shared 契约自检，不是生产/真实栈/Gate 证据。
>
> **2026-12-07 B1-SKETCH-FIX3 后实测（历史时点；已被 B1-SKETCH-FIX4 超越）**：shared 全量
> **46 files / 1574 tests PASS**（`sketch-v2.test.ts` **60** 例；既有
> `sketch-ir.test.ts` 45 例）；`src/modeling` 34 files / **1229 tests**。
> B1-SKETCH-FIX 历史记录 1561/1216 与 `sketch-v2` 47 为旧时点；FIX3 实测
> 1574/1229/60（FIX3 新增 3 例），`sketch-v2.test.ts` 已纳入
> `tsconfig.test.json`。`tsc` build PASS；eslint 0/0；modeling freeze
> **33 modules**
> `sha256:4f3139efbb7c800ad894087f3ea66d096bf91a51cd8a16afbd2597247fb58a9b`
> （manifest 文件 SHA-256 `a75dce1ed986038f05fe5f918abdd81e647e1cbe6fbfb1c4cd66cbcc519ac217`）；
> contract bundle 文件 SHA-256 `a55983d7c03b23d965e9d06226191d252ad0d15127bc86e86eaee9488445e8b2`
> （dirty，`--mode ci` PASS；release 仍被拒）；`check-contract-freeze` PASS
> （RPC 1.87.0/1.1.0、IPC 1.1.0 未变）；root/modeling/sketch-ir runtime exports
> **721/699/67** 未变。FIX3 关闭：v1 无 `vertexIds` legacy 读取、non-own-data
> accessor 0 次短路、嵌套 point/Quantity 未知键白名单。仍为 shared 契约自检，
> 不是生产/真实栈/Gate 证据。
>
> **2026-12-07 B1-SKETCH-FIX4 后实测（历史时点；G6-FIX 复核实测；R1-FIX 当前值见本节顶部）**：shared 全量
> **46 files / 1578 tests PASS**（`sketch-v2.test.ts` **64** 例；既有
> `sketch-ir.test.ts` 45 例）；`src/modeling` 34 files / **1233 tests**。
> FIX4 新增 4 例（legacy own `__proto__`/`constructor`/`prototype`、稀疏/undefined、
> 循环/accessor/非 plain），`deepFreezeClone` 改为 null-prototype +
> `Object.defineProperty` own-data 克隆，snapshot 与 `sourceParamsHash` 同源；
> FIX3 的 1574/1229/60 为上一时点。`tsc` build PASS；eslint 0/0；modeling freeze
> **33 modules**
> `sha256:c62d1a58f9e48b369ef402536b2711250abf488f45ddfc081ae58ac487ce9ff6`
> （manifest 文件 SHA-256 `db9f3537b64c0d407b2fce6529bf56fb771f43669d893dde56475a36359647fa`）；
> contract bundle 文件 SHA-256 `a59829b6b646e3bee6661319814d16b8dcab661ba143bc6ba3a8ee2d246033314e`
> （source `728ae63aab99949b75da5d105785ab3084b755c3` clean，`--mode ci`/`--mode release` PASS；
> clean commit 已创建但未 push/未 release）；`check-contract-freeze` PASS
> （RPC 1.87.0/1.1.0、IPC 1.1.0 未变）；root/modeling/sketch-ir runtime exports
> **721/699/67** 未变。FIX4 工作树时点的 bundle `773fa42f…`（dirty）为历史。
> 仍为 shared 契约自检，不是生产/真实栈/Gate 证据。

### B1 NAMING shared 第一切片（additive；2026-12-06）

- 新增 `identity-v2.ts`：`PersistentRefV2`（Q-1 14-kind、强制 `refVersion:2`）、
  `PersistedRefScope`（document + canonical workspace kind + 单一 version pin +
  显式 config）、`InheritRefScope`、`RegionRefV2`（regionId + 新写
  `paramsVersion:1|2`）、canonical `lbid_` ID 解析器、`TopologyBinding`/
  `TopologyBindingCandidate` 与四态（resolved/stale/ambiguous/unsupported）
  binding 解析、严格确定性 JSON 序列化。
- `identity.ts`：`IdentityRecordState` additive `retiredUndo`；legacy classifier
  新增 feature stableId/FederationGuid/treeId、bare `LubanTopologyId`、
  `FilletEdgeRef`；tree id 与无 body scope 的裸 topology tuple 即使有 provenance
  也 fail-closed。
- 拓扑模型按 D-B0-04/Q-1 收敛为“ID-only Face/Edge/VertexRefV2 +
  TopologyBinding”；**不新增第二个 `TopologyRef` 身份形状**；kernel
  `persistentId` 仅作候选，不能进入 v2 身份。
- 测试覆盖：canonical ID、完整 scope、document-only/partial/head 拒绝、
  legacy bodyKey/ECInstanceId/nodeId/area/index/nearest 拒绝、RegionRefV2
  paramsVersion 门、0/1/>1 binding、tombstone/body/kind/revision/signature
  失败、cross-document/copy-fork 不适用、legacy 分类、`retiredUndo`。
- **未做**：未改任何 RPC/interfaceVersion/DTO wire（Feature RPC 1.87.0、
  legacy 1.1.0、IPC 1.1.0 不变）；未接 backend/BIS schema/resolver/
  preflight/迁移/StandaloneDb/真栈；G-01..G-16 只按 B0 §7.4 部分关闭。
- **B1-NAMING-BACKEND-FIX（MS-only，2026-12-06；最终复跑 2026-12-07）**：
  `identity-v2` 硬化后，backend 定向/全量测试 **47 files / 762 tests PASS**；
  `LubanCAD 1.0.3` 仍默认可读写、`1.0.4` 仅显式 opt-in/migration；lockfile 未变；
  未改 RPC/interfaceVersion；未 commit/push/发布，G0/G1/Stage 1 不变。

### B1 NAMING fix（条件性 P1 + 关键 P2；2026-12-06）

- 关闭 B1-NAMING-REVIEW 的条件性 P1：v2 kind/scope/binding parser 统一经
  own-data 规范化读取；`Object.prototype` 污染与 own accessor 不能补足缺失
  字段或被读取；合法 own data 仍通过。测试含 afterEach 污染清理。
- P2：`assertRefScopeCompatible` 比较 `workspaceRef.kind`；`RegionRefV2.
  paramsVersion` 改 required；sketch-vertex role 只接受 plain object + own
  data，serialize 与 parse 错误一致；`PERSISTENT_REF_V2_KINDS` 冻结。
- `output-revision-leaf.test.ts` 纳入 `test:types` 仍被 `@types/node` 缺失
  阻塞（TS2307 `node:fs`、TS2304 `URL`、TS2339 `import.meta.url`），已记录，
  未强改依赖；vitest 全量仍执行该测试。
- 另记录未修：v1 `_stableIdForDocument` 非 canonical ID、root
  `SketchExternalRef` 遮蔽、v1 读取面原型链问题（详见 B0-NAMING §7.4.1）。
- 边界不变：非 RPC/backend/BIS schema/迁移/真栈/发布/Gate 证据；未 commit。

### B1 P-1=A 参数 shared 切片（B1-PARAMS-SHARED；2026-12-06）

- **只做 Owner 已批准的 P-1=A + ADR-0020 边界**：legacy `type:"any"` 只读透传；
  `legacyReadOnly` 读取/求值投影（`tombstoneState:"active"`；不是第四持久枚举）；
  v2 新 authored Any 在 shared 写入门与 `ParamValue` 双重拒绝；表达式/变量/字段
  数值上下文统一 `unsupportedType`/`detail.kind:"anyNotNumeric"`（保留
  `reason:"AnyIsNotNumeric"`），失败无 value、无 0 回退；`toPersistedVariableType`
  保证内部 `any-readonly` 回写为持久 `"any"`。
- 新增 `VARIABLE_ROW_TOMBSTONE_STATES`（`active/tombstoned/legacyUnresolved`）并
  显式拒绝 `tombstoneState:"legacyReadOnly"`；`ObjectVersionEnvelope.objectKind`
  仍不接受 `variableRow`（P-4-O1）。
- 新增 12 个测试（params/param-eval/version-gate）：legacy Any 读取、v2 升级保留、
  新写拒绝、数值上下文拒绝、无 0 回退、未知高版本、P-2..P-8 未批准路径
  fail-closed。shared 全量 44 files/1431 PASS、lint 0/0、build PASS。
- modeling freeze 更新为 **32 modules `sha256:3d68f65127cf…`**；contract bundle
  `sha256:a59977188a7d…`（dirty，release 仍被拒）；RPC freeze 未变（1.87.0/1.1.0）。
- **未做**：P-2..P-8、web v1 类型门、backend/BIS/迁移、RPC 版本、paired release、
  StandaloneDb/真栈/AT 证据；不宣称 P-1 实现关闭、格式冻结或 Gate 变化。

### B1 PARAMS backend 切片（B1-PARAMS-BACKEND；2026-12-07）

- **已实现（私有 backend；P-1=A + additive 1.0.4 最小持久化）**：
  - legacy `type:"any"` 读/透传：变量表读面继续下发 `"any"`；`updateVariables`
    仅允许与旧文档现有行逐字一致的 Any 行透传，Any 行永不进入数值求值；
  - 新 authored Any 拒绝；数值类型门移除 `"any"`（length=length/number、
    angle=angle/number）；Any 引用在各数值上下文 fail-closed、无 value、无 0；
  - `LubanCAD 1.0.4` additive `ParamsEnvelope`（Feature 唯一 aspect）/
    `VariableTable`/`VariableRow` 最小映射；既有 1.0.3 类逐字不变；Tolerance
    仍嵌入 `paramsJson`（shared 11 类型 DTO），不建第二套 EC 表；
  - ParamsEnvelope 读/写/校验复用 shared contract：v2、canonical digest、
    unknown-key passthrough、authored Any 拒绝、ParamValue/Tolerance 校验；
    未知高版本/篡改 digest/未批准字段 fail-closed 且不覆盖已有损坏 envelope；
  - `VariableRow` `(table,rowId)` CodeSpec 唯一；`historyPosition` 正整数；
    legacy Any 行以 `legacyReadOnly` 投影读取；查询变量行保持不展开；
  - params v2 仅 `NAMING_V2_ENABLED`/显式 `paramsV2` + 1.0.4 类存在时可用；
    默认 1.0.3 路径继续读写 `Feature.params`，不静默升级。
- **验证（backend 定向；非产品/真栈/Gate 证据）**：`tsc` build PASS；changed
  files eslint 0 errors；targeted vitest **7 files/125 PASS**（params
  schema/persistence、Any policy、variables flow、schema additive）、
  feature expression flow **81 PASS**、sketch expression flow **23 PASS**、
  version-gate **6 files/117 PASS**；StandaloneDb 覆盖 1.0.3 默认、1.0.4
  opt-in、冷开、未知高版本与失败零写。lockfile/package 未变；未 commit/push；
  未接 RPC/产品 UI；未跑全量/真栈。
- **仍是 B1 门**：RPC/DTO 版本 bump 与接线、FeatureService 产品路径切换 v2
  envelope、变量整表 → `VariableRow` 迁移（P-3）、双层 paramsVersion（P-4）、
  P-2/P-5/P-6/P-8 其余决策、web v1/v2 类型门、私有 schema/迁移正式评审、
  StandaloneDb 之外的配对发布与真栈 e2e、旧 Any fixture/AT 证据。

### R2 backend v2 fields（R2-BACKEND；2026-12-07；私有 backend，StandaloneDb-only）

- **范围**：只消费 `LubanFeatureRpcInterface` **1.88.0** 的 additive optional v2
  字段（ADR-MAP-16 DRAFT 的 R2 门）；不新增 RPC、不改方法签名、不切换
  params/sketch/topology 持久化、不接 web/真栈。
- **应用层门（默认 off）**：`RPC_V2_FIELDS_MODE=off|shadow|enforce`（默认
  `off`）+ 客户端能力 pin——只有 RPC invocation 的 frontend interfaceVersion
  ≥ 1.88（1.x）才视为显式声明；`off`/`shadow` 只输出 legacy 键集，`enforce`
  也只对声明 1.88+ 的客户端投影 v2。iTwin 握手只保证“1.87 backend 不能服务
  1.88 web”，R2 门覆盖反方向；无法识别客户端（直接/内部调用）按 legacy。
- **输入校验（fail-closed）**：handler 在 service init/版本门/租约/txn 之前调用
  shared `validateFeatureTreeEntryV2Fields`/`validateBodyRefV2Fields`/
  `validateBodyInfoV2Fields`/`validateSketchV2Fields`/
  `validateParamsDeclarationFields`/`validateFaceRefsV2Alignment`（及
  canonical `parsePersistentRefV2`）校验 v2 字段；v2 在场不复用 legacy 句柄；
  未知 `refVersion`/`paramsVersion`、digest 无 version/不匹配、faceRefsV2
  等长/同序/同 scope/无重复失败、v1/v2 混写（如 mirror faceRef+faceRefV2）
  均稳定拒收零写。
- **写者门**：默认 off/shadow 拒收任何 v2 写；`enforce` + 旧/未知客户端返回
  `RPC_V2_WRITER_TOO_OLD`；`enforce` + 声明 1.88 客户端通过校验后，对
  params/topology/body v2 **显式返回 unavailable**（本切片不持久化 v2，绝不
  strip 后静默写 v1）；显式 `paramsVersion:1` 仍走 legacy。digest 复验复用
  shared `buildParamsEnvelope`（与 `projectFeatureOp`/`ParamsPersistence` 同一
  canonical digest 权威）。
- **读投影（仅 enforce + 声明 1.88）**：`FeatureTreeEntry` 输出
  `featureInstanceId`/`refVersion`（Naming ledger ownerKind/ownerKey）与
  `paramsVersion`/`paramsDigest`（ParamsEnvelope aspect）；`BodyInfo` 输出
  `bodyId`/`partId`/`refVersion`；sketch DTO 输出 Naming record 的
  `paramsVersion`/`sketchRevision`。投影只读、不分配/不迁移；ledger
  absent=不输出，ambiguous/corrupt/higher-contract=fail-closed（不取 first）。
  `Feature.paramsVersion=2` 的树行改读 ParamsEnvelope params（不再
  `JSON.parse("")`/不回落 legacy）。**残余**：`designHash`/`regionId` 缺 v2
  sketch design 持久化，未输出（在场时校验）；`partId` 仅在 body 下恰一条
  part 记录时输出。
- **验证（backend 定向；非产品/真栈/Gate 证据）**：`tsc`/`npm run build` PASS；
  新增定向 **27 gate + 8 projection + 14 handler tests**（StandaloneDb 1.0.4
  ledger/envelope、default-off legacy、enforce 输出、digest/faceRefs/v1-v2
  混合/未知版本负例）；连同 config **4 files/74 PASS**；既有
  FeatureService/RPC 回归 **9 files/145 PASS**；lockfile/package 未变；
  未 commit/push；未跑真栈。
- **剩余**：web（R2-WEB 只读消费已 landed，见下节）、真栈 e2e（2026 栈无
  1.88 backend enforce 组合）、FeatureService 产品路径切换 params v2 envelope、
  topology/body v2 求值解析、sketch v2 design `designHash`/region identity
  持久化、v2 写/编辑接线与 paired release；不宣称 RPC/产品/发布/Gate 变化。

### R2 web v2 fields（R2-WEB；2026-12-07；apps/web 只读消费）

- **范围**：只改 `luban-cad/apps/web`。消费 `LubanFeatureRpcInterface` **1.88.0**
  的 additive optional v2 字段（ADR-MAP-16 DRAFT）；**不改** shared RPC 版本/
  backend/editor/native；不新增第二选择/undo/建模权威。**真实 store 行为**：合法
  `BodyInfo.bodyId/partId` 会随 `partSelectionsFromTree` 派生的 part 选择作为
  只读元数据进入 `store.canvas.selection`（`canvasSelectionKey` 参与等值判定），
  但 `connection.selectionSet` 投影、undo 载荷与所有写寻址仍只认 legacy id；
  非法 v2 不进入 store/选择/写目标。v2 不进 FeatureOp 写载荷（仅树行
  `paramsVersion:1` 作为 updateParams 代际声明透传）。
- **新增适配层**：`src/modules/part-studio/internal/rpc-v2-readsurface.ts`
  （纯只读投影）——复用 shared `validateFeatureTreeEntryV2Fields`/
  `validateBodyInfoV2Fields`/`validateSketchV2Fields`/
  `validateFaceRefsV2Alignment`；额外做 region revision pin、edge/face kind 与
  `endFaceRefV2` bound 等价校验（shared 未提供单条 EdgeRefV2 入口）。诊断码
  稳定（shared `rpc-v2/*` + `web-v2/region-revision-mismatch`/
  `web-v2/edge-ref-kind-mismatch`/`web-v2/face-ref-kind-mismatch`/
  `web-v2/face-ref-bound-mismatch`）。
- **字段消费矩阵（读面）**：
  - `FeatureTreeEntry.featureInstanceId/refVersion/paramsVersion/paramsDigest`：
    树行只读徽标/data 属性/标题；v2+legacy 混合提示；非法 v2 → 稳定错误行 +
    该行按 legacy id 的改名/编辑/抑制/删除入口全部禁行（不回退改指）。
  - `BodyInfo.bodyId/partId/refVersion`：零件行只读徽标/data 属性 + 属性对话框；
    唯一 `trustedBodies` 边界（树/视口选择/BRep 拓扑/对话框 owner 推导/Ribbon
    inputFaces/Sketch Use）拒绝非法 v2 body 并显示稳定错误；合法 v2 元数据随
    part 选择进入 `store.canvas.selection`（只读），selectionSet/undo/写载荷仍只认
    `bodyKey`。
  - `SketchDto.paramsVersion/sketchRevision/designHash`、
    `SketchRegionDto.regionId/signature/sketchRevision/paramsVersion`：
    `useSketchSystem` 暴露只读 `v2` 投影；非法 v2 草图/面域整张拒收（activeSketch
    清空 + 稳定错误，不按坐标/面积下标回退）。FeatureDialog 面域读面显示
    revision/designHash/regionId；profile picker 只允许合法 v2 面域命中并携带
    只读 regionId/sketchRevision。
  - `FilletEdgeRef.edgeRefV2`：拾取（FilletEdgePickTool/OnshapeSelectTool）在
    v2 在场时校验，非法即拒收拾取（不退回 legacy `{edge}`）；编辑回显 chips
    显示只读 v2 身份与混合提示。
  - `ShellParams/MoveFaceParams/DraftParams.faceRefsV2`（+ draft
    `neutralFaceRefV2`）、`MirrorParams.faceRefV2`、`ExtrudeParams.endFaceRefV2`、
    `FaceExtrudeParams.faceRefV2`：编辑回显时校验；**合法或非法 v2 均禁提交**
    （web 尚未接线 v2 编辑，避免 stale v2 转发或静默 strip 成 v1 写），并显示
    「v2 编辑未接线」/稳定错误。
- **缺省/失败语义**：v2 键缺省 = legacy 路径逐字不变；v2 在场非法 = 稳定
  code/path 错误 + fail-closed（不 legacy 静默回退）；v2+legacy 并存 = 可见混合
  版本提示。无新增 RPC 调用/轮询/store/listener。
- **R2-WEB-FIX（2026-12-07，关闭 R2-WEB-REVIEW P0/P1）**：
  - **P0 确认门**：`FeatureDialog.handleConfirm` 首行统一检查
    `v2EditBlocked`（params v2 字段 / 树行 `paramsVersion:2` / 非法身份），
    ✓、字段 Enter/`onEnter`、`useDialogCommandHandler` 画布右键确认同守卫；
    失败稳定错误、零 `applyOp`、不 strip/不转发 stale v2；预览 effect 同门。
  - **BodyRef v2**：`readFeatureParamsV2` 识别 `mergeScope[].bodyId/refVersion`
    （shared `validateBodyRefV2Fields`），合法/混合/非法均禁写并带稳定诊断；
    明确**默认禁写、不 strip**（不把 v2 `mergeScope` 静默降为 legacy `{bodyKey}`）。
  - **单一 trustedBodies**：新增 `readTrustedBodies`/`trustedBodyKeySet`
    （`internal/body-display.ts`），树（原始读面直通，错误行可达）、视口选择
    （`OnshapeSelectTool.isBodyTrusted`）、BRep 拓扑、Shell/MoveFace/Draft owner
    推导/FeatureDialog target、Ribbon/CommandPalette inputFaces、Sketch Use 共用；
    invalid v2 body 拒绝并显示 `web-v2/untrusted-body @ <bodyKey>`。
  - **草图读入口统一**：新增 `readSketchOrThrow`（`RpcV2ReadError`，稳定
    `code @ path`）；paste-to-sketch、HoleDialog、FeatureDialog upToVertex、
    SketchUseOverlay 源草图全部经此入口，非法 v2 整面拒收零写；
    `useSketchSystem.error` 在画布可见（role=alert + `data-error`）。
  - **store 真实语义**：合法 body `bodyId/partId` 随 `partSelectionsFromTree`
    派生 part 选择进入 `store.canvas.selection`（只读元数据；
    `canvasSelectionKey` 仅作等值守卫），selectionSet/undo/写载荷仍只认 legacy
    id；不再声称“v2 不进入 store”。
  - **错误 path/代际**：单条 PersistentRefV2 用 shared `parsePersistentRefV2`
    直接解析（不再生成 `faceRefsV2[0]` 假路径）；shared
    `validateFaceRefsV2Alignment` 的 legacy faces 非数组 path 带调用方 `params`
    前缀（helpers 级修复）；`paramsVersion:1` 不显示 v2 徽标、作为 updateParams
    代际声明透传；`paramsVersion:2`/非法身份行编辑门禁写，非法行选择可用但
    重命名/编辑/抑制/删除禁用。
- **WEB-FIX-2（2026-12-07 DOCS-FINAL3，R2-WEB 复核修复）**：FeatureTree 草图编辑
  门（双击/右键/上下文菜单同门）；SketchPierce/FilletEdgePick 使用
  trustedBodies；SketchCreateTool 读面 fail-closed；HoleDialog/CPlaneDialog v2
  身份门；`internal/params-write-declaration.ts` 仅在 v2 声明时携带 digest；
  侧栏复制/粘贴到草图的 v2 目标门；CanvasContextMenu 编辑特征 guard；
  FeaturePattern/SplitPart/Transform 对话框身份门。均为 web 只读/写前门，不新增
  RPC 版本，真栈未跑。
- **验证（本地、非真栈/非发布；2026-12-07 DOCS-FINAL3 最终）**：web 全量 **202 files / 3272 tests PASS**（WEB-FIX-2 后；202/3252 为中间计数，198/3212、200/3223 为历史）
  （R2-WEB-FIX 新增 SketchUseOverlay 文件与 Enter/命令/BodyRef v2/trustedBodies/
  sketch 入口/FeatureTree 非法行/store 真实路径定向例）；shared 全量
  **47 files / 1620 tests PASS**；
  `tsc --noEmit`/`vite build`/`typecheck:e2e`/lint PASS（build 仅有既有
  chunk-size warning）；**未 commit/push；未跑真栈；未改 RPC 版本/backend。**
- **剩余**：真栈 e2e（2026 栈无 1.88 backend enforce 组合；R2-BACKEND 默认
  `RPC_V2_FIELDS_MODE=off`）、v2 写/编辑接线与 paired release、sketch v2
  `designHash`/`regionId` backend 持久化、body `partId` 完整投影、feature
  v2 写入门与 web capability 声明；不宣称产品/发布/Gate 变化。

### B1 QUERY shared 第一切片（B1-QUERY-SHARED；2026-12-06）

- **只做 Owner 已批准的 Q-1/Q-2 shared 契约第一切片**（`query-v2.ts`）：
  - Q-1：`QuerySpecV2.literal.refs` / `ResolvedAnchorBindingV2.refs` 只接受
    `identity-v2.PersistentRefV2`；`OutputRef` 不进 `PersistentRef` 联合，
    仅在显式 `outputRefs`（`CompiledQueryV2`/`QueryResolutionV2`）与
    `ResolvedOutputAnchorBindingV2.outputRef` companion 承载；
    legacy `QuerySpec`/`FaceRef`/`EdgeRef`/`BodyRef`/`bodyKey`/`ECInstanceId`/
    tree-id/裸 topology tuple 明确拒收，仅 v1 `query.ts` 作只读/迁移输入。
  - Q-2：`QuerySpecV2 { queryVersion:2, query }`；每节点 `qnd_`+128-bit
    `nodeId` 创建/accept 分配、parser 只校验不补写；重排/序列化/undo 稳定，
    copy/fork 重分配、跨 document/workspace ref 复用 fail-closed；canonical
    path 仅诊断、不进 hash；`queryHashForV2`/`querySubtreeHashV2`/
    `queryResolutionDigest` 覆盖 queryVersion + nodeId + ordered + anchor /
    output-anchor bindings；缺失/重复/不符 fail-closed；face/edge/vertex 只走
    `TopologyBinding`，无 area/index/nearest/bbox/head/first 回退。
  - 严格版本化 `SelectionSpecV2`/`SelectionInputV2`/`CompiledQueryV2`/
    `QueryResolutionV2`/`QueryVariableRowV2`；`planQuerySpecWriteV2`/
    `checkCanReadQuerySpecV2` 复用 `contractVersion`/`minWriter`/`minReader`
    写者门；op-local/mixed 返回 `unsupported(op-local-domain)`。
- B1-QUERY-FIX（P1-1/P1-2 + P2）后 `query-v2.test.ts` **46 例**；B1-QUERY-FIX2
  关闭复核2的 2 个残余 P1 后 **50 例**；shared 全量 **45 files / 1505 tests**，
  modeling **33 files / 1160 tests**（历史时点；当前最终见 §1 的 47/1620、
  34/1236）；`tsc` build PASS；`eslint` 0/0。
- B1-QUERY-FIX2 关闭项：
  - **P1-A literal + output anchor**：`anchor:"output"` 只允许
    `OUTPUT_ANCHOR_KINDS_V2`（当前仅 `upstreamFeature`）；`literal`/结构节点
    parse 即 `query/invalid-anchor`。validator 的 literal `refs` 相等检查改为
    anchor-kind 无关的 backstop，companion-only 或“正确 projection”也不能绕过。
  - **P1-B 嵌套 parser 原型污染**：`query.ts`/`history-contract.ts` 的
    `expectRecord` 升级为 own-data/null-prototype 规范化（拒绝继承字段与
    accessor）；`identity.ts` 的 strict scope record 同步收紧；`query-v2` 对
    `sourceToken`/diagnostic/`OutputRef` 委托结果做 own-data 深拷贝，解析结果
    全层 null-proto。`Object.prototype.changesetId/.../instancePath` 污染不能
    补足必需字段，也不进入 digest；空 `sourceToken`/diagnostic/`OutputRef`
    拒绝，合法 own data 通过（afterEach 污染清理）。
  - **P2**：owner scope 精确比较改为身份键（documentToken/workspaceId+kind/
    versionRef/configContext），忽略 `documentRef.iModelId`/`workspaceRef.
    ledgerId` 存储 locator；op id 拒绝 `ecinstance:`/`f0:`/`row-`/`tree-`
    前缀包装的存储句柄；`CompiledQueryV2.config` 按 ADR-MAP-06 §2.3/AIRR A9
    补齐并校验等于 selection scope `configContext`；PARAMS 历史计数 1432/1431
    漂移统一为 **1431**（ADR-0020 §14.3 实测）。
- modeling freeze **33 modules `85e94ae6…`**（manifest `5bba5a85…`）；
  contract bundle `6ab6e7be…`（dirty，ci PASS，release 被拒）；RPC/IPC 未变。
  （以上为 B1-QUERY-FIX2 历史时点；当前最终值见 §1 final 块。）
- **未做（preview 仍显式未实现）**：Q-7（新 `resolveQuerySpec` RPC/ADR）、
  N-4（BIS/schema/迁移）、Q-6（前端候选收敛）、X-11、QueryEngine/GS/op-local
  runtime、复合锚点推导、迁移/真栈 e2e、格式冻结、发布。**backend
  resolver/preflight/写回重查第一切片已于 2026-12-07 单独实现
  （B1-QUERY-BACKEND-ANCHOR，StandaloneDb-only，见 §1）**。shared 没有
  preview/compile API，也没有 preview 零写路径；
  `parseQueryNodeIdV2` 明确拒绝 `preview:` nodeId（preview-only 节点不可持久化），
  AIRR A9 的 preview 零写要求仍未实现。

### B1-QUERY-FIX3（ReferenceTarget P1-R + QUERY P2；2026-12-07）

- **P1-R 关闭**：`reference-target.ts` 的 `expectRecord` 升级为
  own-data/null-prototype 规范化（拒绝 inherit/own accessor/非 plain），
  `parseStrictPersistentRef` 不再直接读输入字段，`parseReferenceTarget` 只读
  own `targetKind/ref`；`scope`/`role`/wrapper/OutputRef 结果为深拷贝
  null-proto。`Object.prototype` 污染 `targetKind/ref/kind/bodyId/scope/
  featureInstanceId` 后空 target/空 ref 拒绝，合法 own data 通过且污染值不进入
  输出/digest；afterEach 清理。viewer 仅使用 v1 `query.parsePersistentRef`
  （未改语义），viewer 210 tests + build PASS；editor/web 无引用。
- **P2**：① `query.ts` diagnostic `details` 的 `ownDataCopy` 改
  descriptor-aware，嵌套 accessor 在 `stableStringify` 前拒绝且 getter 不调用；
  ② Q-1 §3.4 B1 形状：MateConnector literal output anchor（恰 1 个 ID-only
  `MateConnectorRefV2` + companion `OutputRef{kind:"mateConnector"}`，identity
  binding 必需，owner lineage 可推导时校验）；③ 复合 MS anchor resolver refs
  记录为 resolver-owned；④ preview/compiled-cache 信任面显式记录、未改行为；
  ⑤ 补 MateConnector 污染与嵌套 diagnostic accessor 测试。
- **验证（B1-QUERY-FIX3 历史时点）**：shared 45/1514 PASS；modeling freeze
  `df621e41…`（manifest `2d4f7e4c…`）；bundle `b4a343ec…`（dirty，ci PASS）；
  RPC 1.87.0/1.1.0、IPC 1.1.0 未变；exports 710/688/36 未变。当前最终值见 §1
  final 块（47/1620、`35b19c43…`、`24875080…`、`15c234d9…`）。
- **未做**：QueryEngine/resolver/AG3、RPC/backend/BIS/迁移/真栈/发布；**QUERY
  终检 P2 Interop scope 仍未登记为已实现/已关闭**：`reference-target.ts` 仅提供
  Interop `InteropRefScope` ↔ canonical `OutputRef` 的显式转换；`QuerySpecV2`/
  Selection 对 `origin:"imported"` 产物的 Interop scope 归属、跨文档/版本 pin
  与 query owner scope 一致性只有 shape/scope 校验，缺专门适配与负例，归
  resolver/backend（AG3/AG6）；Gate 不变。

### B1-QUERY-BACKEND-ANCHOR（私有 backend resolver 第一切片；2026-12-07）

> 状态：**私有 modeling-server 的 StandaloneDb-only 切片已实现**。不接
> RPC/DTO，不改 BIS/EC schema，不迁移数据，不实现 QueryEngine/GS/op-local，
> 不跑真栈，不发布，不 bump RPC/shared 契约版本；不改变 Gate。

- **范围**：新增 MS 文档锚点 resolver（类级描述），输入 `QuerySpecV2` 或
  `SelectionInputV2`，只读消费 NAMING 服务（`resolvePersistentRef`）。
- **解析**：ID-first document anchor；body/sketch/plane/region/mateConnector/
  feature/literal；face/edge/vertex 仅经 active `TopologyBinding`；
  `upstreamFeature` 身份投影；已物化 `OutputRef` companion；Query Variable
  anchor-only 递归（caller 提供 v2 history row）。0→stale、1→resolved、
  >1→ambiguous；op-local/结构树/不可推导锚点→unsupported；无 area/index/
  nearest/bbox/head/first 回退。
- **scope/bindings**：请求 scope 完整 pinned；literal ref 与 owner scope 全等；
  output pin/candidate 必须 pinned 且 document/workspace/version/config 全等；
  每 anchor 恰一 identity binding、output anchor 恰一 companion binding；
  最终由 shared `validateResolvedAnchorBindingsV2` 校验并产出 queryHashRoot/
  resolutionDigest。
- **preflight/写回重查**：preflight 与 resolve 同一路径，read-only、零初始化、
  零写（pass/fail 均零元素/aspect/事务）；写回重查逐项校验 baseRevision/
  sourceToken/lease/queryHashRoot/resolutionDigest/resolverVersion，任一不符
  →`query/stale-base` 零写；resolution 失败→`query/anchor-unresolved` 零写。
- **Selection/legacy**：cardinality（min/max）与 identity-checkable filters
  （entity/region/feature）；bodyKind/geometry/feature-interface/propagation
  返回 unsupported；legacy FaceRef/EdgeRef/BodyRef/bodyKey/tree-id 仅归一为
  显式只读 dual-read 输入（NAMING `LegacyNamingRef`），不可写入 QuerySpecV2。
- **验证（backend 定向，不是 shared 基线）**：resolver **17 tests PASS**；
  连同 NAMING 回归 **3 files/48 tests PASS**；backend `tsc` + `npm run build`
  PASS；changed-files eslint 0/0；package.json/pnpm-lock 未改；未跑全量/真栈。
- **未做**：Q-7 `resolveQuerySpec` RPC/ADR；N-4 BIS/schema/迁移；Q-6 前端候选
  收敛；X-11；QueryEngine/GS/op-local runtime；复合锚点推导（ownerBody/union/
  intersect/subtract）；preview/compile；StandaloneDb 之外的迁移/回滚演练；
  真栈 e2e；paired release；格式冻结；Interop scope 适配。**不宣称 RPC/
  QueryEngine/产品/发布/Gate 变化。**

### B1 SKETCH shared 切片（B1-SKETCH-SHARED；2026-12-07）

- **已实现（shared-only contract/parser）**：`sketch-ir.ts` 新增严格
  `parseSketchDefinitionV2`/`validateSketchDefinitionV2`（行级 `paramsVersion:2`
  唯一、canonical ID、v2 plane `PersistentRefV2`、vertex `nominal`、v2 external
  source/binding、solved/positional/handle fail-closed、image default no profile、
  no `class:"reference"`）、`readSketchParams`/`classifySketchParamsVersion`/
  `createLegacySolvedSnapshot`（v1 只读深冻结 `legacySolvedSnapshot`；v2 严格设计；
  未知高版本零写）、`planSketchV2Write`（document 门=contract 三字段 + 行级
  paramsVersion；`namingRecordSchemaVersion` 不参与；稳定码
  `PARAMS_VERSION_UNSUPPORTED`/`CONTRACT_WRITER_TOO_OLD`/`sketch/high-version`）、
  `parseSolverNeutralSketchIR`（solverLength/AngleTolerance 与 audit-only
  `modelingToleranceDigest`；拒绝 modeling Tolerance/handle/solved 表；
  `canonicalSolverNeutralConstraintOrder`）、`matchSketchOutputRegionRef`
  （RegionRefV2 ID-first matcher，无 area/index/nearest/bbox 回退）、
  `SKETCH_B1_IMPLEMENTATION_GATES`（X-05/X-11/AT-12/NR/conic/A8/A10 标记）。
- `SketchSolveResult` 容差字段硬化为 `solverLengthTolerance`/
  `solverAngleTolerance`；`modelingToleranceDigest` 仅审计且不进 `solvedHash`；
  `ok` 仅 solved、under 默认不可消费、over/failed 不出 output、无 conflict status。
- **验证（B1-SKETCH-FIX4 后历史时点）**：shared **46 files / 1578 tests PASS**
  （`sketch-ir.test.ts` 45 + `sketch-v2.test.ts` 64；`src/modeling` 34 files /
  1233 tests；B1-SKETCH-SHARED/FIX/FIX3 旧计数 1203/1216/1561/1574 为历史时点）；
  `tsc` build PASS；eslint 0/0；modeling freeze **33 modules**
  `sha256:c62d1a58f9e48b369ef402536b2711250abf488f45ddfc081ae58ac487ce9ff6`
  （manifest `db9f3537b64c0d407b2fce6529bf56fb771f43669d893dde56475a36359647fa`）；
  bundle `a59829b6b646e3bee6661319814d16b8dcab661ba143bc6ba3a8ee2d246033314e`
  （source `728ae63aab99949b75da5d105785ab3084b755c3` clean，`--mode ci`/`--mode release` PASS；
  clean commit 未 push/未 release）；RPC 1.87.0/1.1.0、IPC 1.1.0 未变；
  root/modeling/sketch-ir runtime exports **721/699/67**（记录时点，非冻结基线）。
- **未做**：未改 RPC/interfaceVersion/backend/BIS/native/editor/viewer/web；未实现
  solver worker/求解、拖动会话、推断 commit、HITL/可逆 op、迁移执行、
  StandaloneDb/真栈/发布；X-05（A8/A10 不得 PASS）、X-11、S-4/AT-12（Not
  Runnable/No Pass）、NR-008/009/010/conic、私有 schema/迁移评审仍为 B1 门。

### B1 SKETCH fix（B1-SKETCH-FIX；2026-12-07；shared-only TDD）

- **P1-1 派生 solved state 关闭**：`findForbiddenSketchDesignField` 的分类改为
  camel/snake/kebab/大小写/前导下划线归一化 token 扫描；`solve`/`solved`/
  `solution`/`solveResult`/`solveState`/`warmStart` 及其变体在 entity/
  geometry/constraint/externalRef/IR 任意深度命中即
  `sketch/legacy-solved-field`；合法 `solverId`/`solverVersion`/
  `solverLengthTolerance` 等 `solver*` 字段不受影响。
- **P1-2 handle 变体关闭**：`libslvs*`/`slvs*`、`kernelHandle`/`kernelId`、
  `workplane`/`workPlane`/`work_plane`、`session*`、`*Handle` 统一
  `sketch/backend-specific-handle`。
- **P1-3 旧 ref/双形态关闭**：v2 plane 同时携带 `ref` 与 legacy `reference`
  拒绝；binding 同级 `externalRefId` 与 v2 `ref`、ref 内双形态均拒绝；
  v2 externalRef 携带 `entityIds`/`LubanTopologyId`/`externalRefId` 拒绝。
  所有 parser 返回 own-data 净化副本（null-prototype 深拷贝），不返回 raw。
- **P2**：`createSketchSolveResult` 禁止 solved/under 携带
  failed/redundant/conflictRank；`planSketchV2Write.paramsVersion` 改为必填
  （null/undefined 不再默认 2）；v2 entity `curveIds`/`vertexIds` 要求
  canonical `lbid_` 且 vertexIds 集合与 owned vertices 一致；IR
  bindings/initialParams/anchorVertices/draggedSet 必须引用 IR 内实体/顶点；
  `SketchOutput.scope` 必填并跨 document/workspace fail-closed；
  `sketch-v2.test.ts` 纳入 `tsconfig.test.json`，1203→1204 文档漂移修正。
- **验证（FIX3 后时点）**：shared 46/1574 PASS；`src/modeling` 34/1229；
  eslint 0/0；build PASS；modeling freeze `4f3139ef…`（manifest `a75dce1e…`）；
  bundle `a55983d7…`（dirty，ci PASS，release 被拒）；RPC 1.87.0/1.1.0、IPC 1.1.0
  与 exports 721/699/67 未变。FIX4 当前值见本节末与 §1。
- **边界**：未改 RPC/backend/native/editor/web；未实现 solver、迁移、真栈、
  发布；不宣称 Gate/性能/格式冻结。

### B1 SKETCH fix3（B1-SKETCH-FIX3；2026-12-07；shared-only TDD）

- **P2 v1 vertexIds 兼容**：`SketchEntityBase.vertexIds` 恢复 optional（v1 legacy
  rows 不持久化该列表）；required 校验移入 v2 parser（`validateSketchEntity` 新增
  `requireVertexIds` option，仅 `parseSketchDefinitionV2` 传 true）；v2 双向集合
  校验保留，v1 仅在显式携带列表时做一致性检查。新增 v1 正/负例与 v2 负例。
- **P2 non-own-data 短路**：`pushNonOwnDataDiagnostic` 命中 own accessor/稀疏洞/
  class instance 等即 early-return 稳定诊断；entity/constraint/definition(v1+v2)/
  IR/output/externalRef parser 均在读取任何字段前返回，getter 调用 0 次，
  不再可能二次读取或抛错。
- **P2 嵌套标量白名单**：2D point（geometry start/end/center/points、text/image
  placement 角点、vertex nominal）只允许 x/y；solver frame 3D 向量只允许 x/y/z；
  `Quantity.nominal` 只允许 value/unit/dimension，`dimension` 只允许
  length/angle；未知键 `sketch/invalid-envelope` fail-closed。
- **验证（FIX3 时点）**：shared 46/1574 PASS；`src/modeling` 34/1229；eslint 0/0；
  build PASS；modeling freeze `4f3139ef…`（manifest `a75dce1e…`）；bundle
  `a55983d7…`（dirty，ci PASS，release 被拒）；RPC 1.87.0/1.1.0、IPC 1.1.0 与
  exports 721/699/67 未变。仍为 shared 契约自检，不宣称 solver/backend/迁移/发布/Gate。

### B1 SKETCH fix4（B1-SKETCH-FIX4 / G6-FIX；2026-12-07；shared-only TDD，关闭 legacy snapshot P1）

- **P1 legacy `__proto__` 污染/哈希不一致**：`deepFreezeClone` 改为严格 own-data
  克隆：对象 `Object.create(null)`，每个 key 经 `Object.defineProperty` 写入，
  own `__proto__` 保持 own data（不触发原型 setter），`constructor`/`prototype`
  同样保留；`sourceParamsHash` 与 `snapshot` 均从同一冻结副本经 canonical JSON
  生成，杜绝“hash 含键、快照丢键/原型被改写”。
- **P1 严格 JSON-like**：只复制 own enumerable data key；own accessor 0 次调用；
  稀疏数组/hole、`undefined`、非有限数、function/symbol/bigint、非 plain
  （Date/Map/class）、循环/共享引用均以稳定 `sketch/invalid-value` 拒绝
  （`details.reason` = `nonOwnDataField`/`undefinedValue`/`nonFiniteNumber`/
  `unsupportedType`/`cycle`）；顶层非对象仍 `sketch/invalid-envelope`。
- **P2 hash 说明**：`sourceParamsHash` 明确为 `legacy-params-v1:` + 64-bit
  FNV-1a canonical digest（非密码学/非防篡改，仅迁移对照/回滚 pin）；算法未变、
  未版本化改名，不破坏 cache/fixture。
- **测试**：新增 4 例（顶层/嵌套 own `__proto__`、`constructor`/`prototype`、
  稀疏/undefined、循环/accessor/非 plain）；断言 own key 保留、null prototype、
  深冻结、`sourceParamsHash` 与 snapshot canonical 一致、`Object.prototype` 未污染。
- **验证（FIX4 后历史值）**：shared **46/1578 PASS**；`sketch-v2.test.ts` **64**；
  `src/modeling` **34/1233**；eslint 0/0；build PASS；modeling freeze
  `c62d1a58…`（manifest `db9f3537…`）；bundle `a59829b6…`（source `728ae63aab` clean，
  ci/release PASS；clean commit 未 push/未 release）；RPC 1.87.0/1.1.0、IPC 1.1.0 与
  exports 721/699/67 未变。
- **边界**：未改 RPC/backend/native/editor/web；未实现 solver/迁移/真栈/发布；
  不宣称 Gate/性能/格式冻结。

### B1 SKETCH backend service slice（B1-SKETCH-BACKEND-SERVICE；2026-12-07；私有 backend，StandaloneDb-only）

> 状态：**私有 modeling-server 的草图设计服务第一切片已实现**。不接 RPC/DTO，
> 不新增 BIS/EC schema 类，不迁移数据，不持久化 v2 design，不实现 solver/拖动/
> 推断/迁移执行，不跑真栈，不发布，不 bump RPC/shared 契约版本；不改变 Gate。

- **legacy 只读**：旧 `Sketch.params`（v1）整体读取为 deep-frozen
  `legacySolvedSnapshot`；不解释 solved、不重命名/不 strip、不分配身份、读零写；
  `paramsVersion>2` 零写；v2 design 出现在 legacy params 中按双存储形态
  fail-closed。
- **v2 写计划**：shared 严格 parser 解析 `SketchDefinitionV2`；计划包含
  `paramsVersion=2`、fully pinned scope、identity 需求（显式
  `allocation:"deferred-to-naming-service"`、`allocatedHere:false`）、
  `RegionRefV2`（scope/sketchId/paramsVersion/revision 校验）、只读
  `legacySolvedSnapshot`、`planSketchV2Write` 文档/写者版本计划与 FeatureOp
  envelope 占位（`B-15-06`；不批准真实 opId/baseRevision/idempotencyKey）。
  未知高版本/旧 writer/solved 键/双形态/未批准字段稳定码零写；计划固定
  `committable:false`、`writePlanOnly:true`、`persistenceImplemented:false`。
- **版本/格式门**：默认 1.0.3 不写 v2；v2 仅 `NAMING_V2_ENABLED`/显式
  `paramsV2` 且检测到兼容 `SketchDesign` 格式时进入计划；1.0.4 当前无该类，
  真实库上返回 `SKETCH_V2_FORMAT_UNAVAILABLE`；本切片不新增 schema 类、不持久化。
- **只读 IR/消费**：shared `parseSolverNeutralSketchIR` 严格解析并 deep-freeze；
  不 import/调用 solver；`solverLengthTolerance`/`solverAngleTolerance` 与
  audit-only `modelingToleranceDigest` 分离；仅 `validity.valid &&
  validity.outputEligible` 可消费，under 默认 blocked。
- **显式 gates**：X-05/X-11 blocked、S-4/AT-12 Not Runnable、NR-008/009/010/
  conic pending、A8/A10 blocked 且不 PASS；drag/inference/accept-as-driven/
  conic/solver 等能力在写前拒绝。
- **验证（backend 定向；不是 shared 基线/真栈/Gate 证据）**：新增服务层
  **14 tests PASS**（StandaloneDb 1.0.3/1.0.4、legacy deep-freeze/零写、v2
  parse/plan、solved 禁入、under/outputEligible、unknown high、旧 writer、
  双形态、conic、X-05 gate、失败零写）；backend `tsc`/`npm run build` PASS；
  changed-files eslint 0/0；package.json/pnpm-lock 未改；未跑全量/真栈；未接 RPC。
- **仍未做（B1 门）**：`SketchDesign`/`SketchSolveReceipt`/`SketchOutputRecord`
  schema 类与私有 schema/迁移评审；v2 持久化/已存 v2 dual-read；solver worker/
  求解/拖动/推断/accept-as-driven；迁移执行/回滚演练；RPC/UI 接线与 paired
  release；真栈 e2e/AT 证据；X-05/X-11/S-4/AT-12/NR/conic/FeatureOp envelope。
  **不宣称 solver/native/拖动/迁移/RPC/发布/Gate 变化。**

### B1 SKETCH BIS 数据迁移切片（B1-SKETCH-BIS-MIGRATION / M3；2026-12-07；私有 backend，StandaloneDb-only）

> 状态：**私有 modeling-server 的 M3 草图 BIS 数据迁移切片已实现并通过定向
> StandaloneDb 测试/类型检查/build；不是产品写路径、solver/native、RPC/UI、
> 真栈、release 或 Gate 证据。** 公开仓只记录类别级事实；不写私有路径/native 证据。

- **1.0.4 additive schema**：`SketchDesign`（UniqueAspect；paramsVersion/
  sketchRevision/designHash/definitionJson/planeJson/unitSystemJson/updatedAt/
  updatedBy）、`SketchSolveReceipt`/`SketchOutputRecord`（UniqueAspect 派生 cache；
  M3 不写）、`SketchOwnsSketchDesign`/`SketchOwnsSolveReceipt`/
  `SketchOwnsOutputRecord` 关系、`Sketch` 行级 nullable `sketchId/paramsVersion/
  sketchRevision/designHash/lastReceiptId`。1.0.3 XML 逐字不变；1.0.4 required
  classes 增加三个 sketch 类；schema>1.0.4/缺类/行级 `paramsVersion>2` fail-closed。
- **迁移规则**：旧 `Sketch.params` 原字节只读 `legacySolvedSnapshot`；
  `SketchDesign` 只含设计事实，`migration.sourceParamsHash` 指向旧快照；只迁移
  可验证的 plane/entities/constraints（point/line/circle/arc/spline→bezier、
  显式结构 binding、16 类手工约束子集与 distance/radius/diameter/angle 尺寸）；
  实体/顶点标注 `nominalSource:"legacySolvedSnapshot"`；不写 solved/派生几何/
  SketchOutput/Region/Receipt。NamingService 在写事务内分配 canonical `lbid_`
  并建 Sketch/plane/featureInstance/entity/vertex/constraint `NamedRecord`
  （文档作用域 + parent）；旧 local int 只作 `LegacyNameMapping.sketchLocalInt`/
  报告，不进入 v2 身份；不分配 region 身份。不可验证（externalRefs/projected/
  表达式/未支持 kind/缺几何/重复 local id/裸实体最近点/plane 退化）保持 legacy
  只读，不按 area/index/nearest 猜。
- **事务/CLI**：显式 `sketchV2:true`/CLI `--sketch-v2`（1.0.3/产品默认不迁移）；
  apply 单事务（分配 + aspect + 行级 marker + LegacyNameMapping + operation
  receipt）失败 abandon 零写；幂等；dry-run/verify 只读；CLI 复用 G7 的
  backup/manifest/staging 原子替换/rollback；verify 校验 schema/类/行标记、
  SketchDesign canonical hash/严格 parse/旧快照 sourceParamsHash、NamedRecord
  active/parent、v2 cache designHash/revision；`--verify --sketch-v2` 要求无可迁移
  legacy 行（未解析行允许只读）。
- **验证（backend 定向；不是 shared 基线/真栈/Gate 证据）**：新增 M3
  **35 tests PASS**（feature 29 + CLI 6）；定向回归 **7 files / 100 tests PASS**；
  backend `tsc`/`npm run build` PASS；changed-files eslint 0；package.json/
  pnpm-lock 未改；未跑全量/真栈。
- **仍未做（B1 门）**：solver/solver worker、拖动/推断/accept-as-driven、native、
  RPC/UI、已存 v2 产品 dual-read、region/SketchOutput 生成、真栈 e2e、paired
  release、私有 schema/迁移正式评审、FeatureOp envelope；X-05/X-11/S-4/AT-12/
  NR-008/009/010/conic 未关闭（A8/A10 不 PASS；AT-12 Not Runnable）。
  **不宣称 solver/native/拖动/迁移完成/RPC/发布/Gate 变化。**

### R2-BACKEND / M2 / M3 复核修复（2026-12-07 DOCS-FINAL3；私有 backend，StandaloneDb-only）

> 状态：**复核修复已落地并通过定向测试/构建；仍非 RPC/UI/真栈/配对发布/Gate
> 证据。** 公开仓只记录类别级事实，不写私有路径、密钥或 native 证据。

- R1 `projectFeatureOp` 的 `RAW_OP_KEYS` 缺口已由 shared `params-envelope.ts` 与
  测试关闭：`insertFeature`/`updateParams` 已含 `paramsVersion`/`paramsDigest`，
  仅显式 v2 声明可投影、v1 fail-closed、digest canonical/配对。
- NAMING evidence binding 在 migrate 前零写；preflight stableId 计数对账；
  parser own-data 硬化。
- M3：>2 coincident 保持 unresolved；distance 因 unsigned `minimumDistance`
  契约刻意 unresolved；malformed externalRefs fail；paramsVersion 0/负值
  blocked；多个 `SketchDesign` aspects blocked；required relationships；no
  workspace fallback；constraint local-int mappings。
- `PartStudioMigration` 拒 v2 sketch/空 params；pattern/mirror v2 source
  resolution；delete planning verify；`RpcV2Fields.sketchElement`；M2 空 rows
  按 authority-corrupt；1.0.4 preflight 在 migrate 前阻断空 markerless params
  （零写）。
- **DOCS-FINAL3 时点残余（2026-12-07 后续已收口，见下节）**：pre-M3 1.0.4 文档
  `SCHEMA_PRE_M3_104_UNSUPPORTED`（X-30）；`applyLubanCad104Migration` 非跨阶段
  all-or-nothing（CLI staging/backup 缓解）；`v2-fields.ts` 语义不在 RPC
  interface freeze（X-31）。**2026-12-07 DOCS-X31：X-30 定为 recreate-only、
  X-31 已关闭、X-32 登记**；旧文档仍需重建，不得写成“兼容已修复/已关闭”。

### 2026-12-07 DOCS-X31 决策收口：X-30 recreate-only / X-31 gate / X-32 原子性

> 本节只记录决定、残余边界与本地验证；不改代码行为、Gate/Stage 或发布状态。

- **X-30（DECIDED，recreate-only，owner directive 2026-12-07）**：Owner 指令
  “架构/技术路线定稿前 demo 数据无需保留”。pre-M3 1.0.4 文档继续以
  `SCHEMA_PRE_M3_104_UNSUPPORTED` 显式拒绝；**不构建 in-place repair
  migration**；旧文档重新创建。不是兼容/修复/Gate/release 关闭；本次无代码
  改动。
- **X-31（已关闭，2026-12-07）**：新增 `scripts/check-rpc-validator-freeze.mjs`
  + `docs/architecture/rpc-validator-freeze.json` +
  `scripts/check-rpc-validator-freeze.test.mjs`；冻结
  `luban-cad/packages/shared/src/rpc/v2-fields.ts` 的完整模块 token 流（导出声明
  + 内部函数体；注释/空白忽略），CI `unit` job 运行专用步骤。未改
  `contract-freeze.json`/contract bundle/schema 语义，RPC 1.88.0 不变。残余：
  委托依赖模块（`identity-v2`/`params-envelope` 等）语义由 modeling 导出面冻结
  与单测覆盖；本 gate 不是 release/Gate 证据。本地实跑：新 gate/test PASS；
  既有 `check-contract-freeze`、`check-modeling-freeze`、
  `check-contract-bundle --mode ci|release` 均 PASS。
- **X-32（ACCEPTED RESIDUAL，2026-12-07）**：`applyLubanCad104Migration` 直接
  服务调用顺序执行 schema/version/naming/params/sketch，**非跨阶段
  all-or-nothing**；支持路径仅维护 CLI/staged（backup + manifest + staging 原子
  替换；失败目标零写）。不做代码改动；直接服务 API 调用者不在支持范围；不得
  宣称跨阶段全有或全无。
- 未 commit/push/release；X-07/X-29/X-30 代码行为未改；Gate/Stage 不变。

### G7 文档版本维护 + M1 NAMING + M2 Feature.params 数据迁移 CLI 切片（私有 backend，StandaloneDb-only；2026-12-07）

> 状态：**维护 CLI `migrate-lubancad` 已实现文档版本迁移 + M1 NAMING + M2
> Feature.params→ParamsEnvelope v2 子集**。文档版本：1.0.3→1.0.4 additive
> schema、current 版本记录与 `Feature.stableId` 回填 + 本地文件备份/manifest/恢复。
> M1 NAMING：为有证据的 legacy feature/body 写 `NamedRecord` +
> `LegacyNameMapping`，为有持久 topology id-map 证据的 face/edge/vertex 写
> `TopologyBinding`；其余保持 legacy 只读。M2 PARAMS（P-1=A）：安全 legacy
> `Feature.params` 经 shared envelope/digest 迁移为 v2，同事务写 marker 并清空
> legacy params；Any/损坏/未知高版本保持 legacy 只读（unmapped，不 strip）。
> **不做** P-3 变量整表→`VariableTable`/`VariableRow`、P-4 文档级双层
> paramsVersion、Part/composite PartId；Sketch M3 由独立
> `B1-SKETCH-BIS-MIGRATION` 切片实现（CLI `--sketch-v2`；region/SketchOutput
> 派生输出不做）；不接 HTTP/RPC/UI/真栈，不发布，不改变 Gate；1.0.4 仍非默认
> 产品版本。

- `--dry-run`：只读清点 schema/记录、Feature stableId/params、sketch、variables、
  bodies、naming 计数与 blockers/unmapped，输出确定性 `inventoryDigest` 与
  备份需求；零写。
- `--apply --backup <path>`：无备份拒绝；本地文件 copy + `<backup>.manifest.json`
  （sha256/字节数/迁移前 schema/记录状态/migrationId）；在目标同目录 staging
  copy 上执行显式 `namingV2:true`/1.0.4（additive schema + stableId 回填 +
  current 记录），成功后原子替换；失败目标零写、备份保留、staging 清理、可重试；
  幂等；报告计数/哈希/unmapped/audit。
- **M1 NAMING 数据迁移（apply 内）**：文档版本 current 后，为 legacy feature/
  body 建 canonical `lbid_` `NamedRecord` 与 `LegacyNameMapping`；为
  `topologyNodeEntity` 引用在有持久 id-map 证据时建 `TopologyBinding`。
  只迁移可验证 provenance + `preMigrationHash`/revision 的 unique 项（feature：
  显式 stableId/FederationGuid + 非 discarded OpLog 且无未撤销 deleteFeature；
  body：authored active BodySolid + BIS FederationGuid；topology：`--evidence`
  的 `bodyKey/outputRevision/kind/persistentId` id-map）。其余保持
  `legacy-unresolved`/`ambiguous`/`missing`，不按当前唯一 ID/area/index/nearest
  猜；`resolution` 只用 `unique/ambiguous/missing/unsupported`；tombstone/
  `retiredUndo` 不复用、split 多后继不选首条、lineage 环 blocked；apply 单事务
  提交、失败零写；`migrationId+legacyKind+legacyKey` 幂等。
- `--evidence <path>`：dry-run/apply/verify 的 topology id-map 证据输入（JSON，
  严格校验；缺失/非法结构化拒绝、目标零写）；报告含 `namingMigration` 计划/结果、
  per-entry resolution/evidenceHash/preMigrationHash/revision 与 digest；备份
  manifest 增 `namingPlanDigest`/`evidenceSha256`。
- **M2 Feature.params 迁移（apply 内；显式 `paramsV2:true`）**：legacy
  `Feature.params` JSON 经 shared `buildParamsEnvelope`/`computeParamsDigest`
  包成 v2 `ParamsEnvelope`；同一事务写 envelope + `Feature.paramsVersion=2` +
  清空 legacy params；已 v2 项跳过（幂等/重试）；任一写失败 abandon（该批零写）。
  P-1=A：authored Any/损坏 JSON/非对象/payload 未知高 `parserVersion`/
  envelope 形态 legacy JSON 保持 legacy 原文（unmapped，不 strip）；
  `Feature.paramsVersion`/`ParamsEnvelope.paramsVersion` 高版本或双权威在写前
  fail-closed（零写）。1.0.3 默认不迁移；报告 `paramsMigration` 计划/结果、
  unmapped groups、digest、`openItems=["P-3","P-4"]`，并注明 P-2/P-5/P-8 未实现。
- `--verify`：schema=1.0.4、必需类/属性、单条 current 记录、`Feature.paramsVersion`
  单权威（含 ParamsEnvelope 一致性）；schema=1.0.4 时同时校验 NAMING ledger/
  record/mapping/binding/lineage 完整性；显式 paramsV2 时要求 feature params
  pending=0、无 authority 冲突、unmapped 保留 legacy 原文；只读。
- `--rollback --backup <path>`：仅接受 manifest/sha256/源路径/迁移前版本状态匹配的
  迁移前备份，文件级恢复并只读复验；不做 schema downgrade（M2 params 一并恢复为
  legacy 原文）。
- **仍未做**：P-3 变量整表→`VariableTable`/`VariableRow` 迁移、P-4 文档级双层
  paramsVersion、P-2/P-5/P-8 持久表达式/Tolerance/传播、Part/composite PartId、
  BriefcaseDb checkpoint/远端备份、产品迁移命令/操作 UX 与用户提示、RPC/paired
  release、真栈 e2e。Sketch M3 已由 `B1-SKETCH-BIS-MIGRATION` 单独实现
  （StandaloneDb-only，显式 `--sketch-v2`；region/SketchOutput 派生输出与产品
  dual-read 仍未做）。上述 v1 数据在报告中列为 unmapped/open/legacy 只读。
- **验证（backend 定向；不是真栈/Gate 证据）**：StandaloneDb 1.0.3/1.0.2
  fixture；dry-run 零写、无备份拒绝、apply/幂等/1.0.4 no-op、部分迁移重试、
  verify、rollback/恢复、未知高版本拒绝；NAMING 覆盖 feature/body/topology 证据、
  0/1/>1、tombstone/retiredUndo、重复/环/多后继、copy/fork、损坏 ledger、
  evidence 校验与 CLI 接线；M2 覆盖普通/空对象/空串/损坏/非对象/Any/payload 高
  parserVersion/高 marker、dry-run 零写、apply/verify/幂等/重试、单权威、
  unmapped 不 strip、authority 批次零写、1.0.3 默认不迁移与 CLI 全命令接线。
  G7 M1 定向 **6 files / 83 tests PASS**；M2 定向 **4 files / 77 tests PASS**
  （含 M2 新增 11 tests 与 CLI 19 tests）；`tsc`/`npm run build` PASS；
  changed-files eslint 0；package.json/pnpm-lock 未改；未跑真栈。
- **不宣称**：产品迁移完成、P-3/P-4 已实现、参数/草图/Part 全量数据迁移、
  Briefcase checkpoint、RPC/UX、发布或 Gate 变化。

### G8 本地 web 生产镜像（2026-12-07；非发布产物）

> 状态：**本地 Docker 生产构建已完成，仅本地 tag；不是 GHCR 发布、不是 release
> 证据；构建于 G6-FIX 之前，不包含 FIX4/G6-FIX。**

- 构建：`tiangong-kaiwu-web:g8-local`；Docker build exit 0（总耗时约 224s；
  镜像内 Vite production build OK，chunk-size warning 为既有）；OCI revision label
  `ae8f959883a70c385e38fdb2794032d96cfbbad6`（HEAD；工作树 dirty）；
  镜像 manifest list `sha256:4e7824089e94be809e8efd70e1dd15df51b37f7d4f4bc0d20966d5a5efff4386`。
- 边界：未推送/未打 release tag、未执行 `verify-stack` 产物对齐、未重建
  modeling-server；不得作为发布或 Gate 证据。

### G9 回归（2026-12-07；G6-FIX 前基线）

> 状态：**一次全量构建/单测/门禁回归；回归前后 `git status` 与 `git diff`
> 哈希一致（未改工作树）；不是产品/真栈/Gate 证据。** 该次回归运行在 G6-FIX
> 之前（shared 46/1574、freeze `4f3139ef…`）；G6-FIX 只改 shared sketch parser
> 与测试（+4），其余包未受影响。

- 单测：shared **46 files / 1574 tests PASS**（G6-FIX 后 **46/1578**）；
  viewer **2 files / 35 tests**；editor-backend **4/65**；editor-frontend
  **5/33**；web **195 files / 3107 tests** PASS（jsdom canvas `getContext`
  提示为既有噪声）。
- 构建/lint：shared、viewer、editor-common/backend/frontend、web 的 build/lint
  命令日志无错误输出（web Vite chunk-size warning 为既有）。
- 门禁：`check-modeling-freeze` OK（当时 33 modules `4f3139ef…`；G6-FIX 后
  `c62d1a58…`）；`check-contract-freeze` OK（RPC 1.87.0/1.1.0、IPC 1.1.0）；
  `check-contract-bundle --mode ci` OK（dirty，WARN）；`--mode release` 因 dirty
  被拒（exit 1，预期）；`verify-capability-ledger` OK；`check-ci-test-coverage` OK。
- G3 e2e（N3C 握手正向/缺失、N3E editor IPC 门）已记录在
  `PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md` §3.2/§3.3 与证据目录
  `docs/architecture/G3-N3CDE-E2E-EVIDENCE-2026-12-07/`；G7 CLI 见上节。
- **DOCS-SYNC2 复核（2026-12-07）**：docs 回写后重跑四个检查
  （`check-modeling-freeze` / `check-contract-bundle --mode ci` /
  `check-contract-freeze` / `verify-capability-ledger`）均 exit 0；另复跑
  `@luban-cad/shared` 全量 **46 files / 1578 tests PASS**；docs 不在冻结算子
  输入内，freeze/bundle 哈希不变。
- **DOCS-CLEAN（2026-12-07）**：clean commit `728ae63aab` 已创建（未 push/未
  release）；bundle 在该 clean commit 上重生成 `a59829b6…`
  （`source.dirty=false`、`dirtyEntryCount=0`；`--mode ci`/`--mode release` 均
  PASS）。上文 G9 的 dirty/WARN 与 release 被拒记录保留为历史；Gate 不变。

覆盖：ID/引用解析、单位/表达式、Query/Selection、Feature/Port、history/DAG、
GS 协议、sketch/solve 结果、mate/occurrence、config、interop、metadata/drawing/BOM、
security/HITL、command/undo/journal、recipe/agent、direct edit、collaboration、
PDM/version、ReferenceTarget（PersistentRef | OutputRef）显式边界与只读适配、
typed workspace/tab/selection 契约。

### workspace/selection 契约（additive）

- `workspace.ts`（T1-Y；T1-AB 硬化到 `map-typed-workspace-selection/2`）：
  DocumentLocator/DocumentRef、TypedWorkspaceRef、WorkspaceRoute、LubanTab/
  TabDirectory、WorkspaceModule descriptor、SelectionRef/SelectionDomain 适配；
  选择 kind 身份字段白名单、occurrence path 不可持久化、legacy `CanvasSelection`
  只读解析等 fail-closed 规则；不实现 session host/viewport/store/RPC/BIS 持久化。
- T1-AD P2 债务见下；该契约仍未接 RPC/backend/产品路径，也不是格式冻结。

### 前端/查看器 additive 接入

- web `modeling-field-contract` 37 tests；v2 opt-in 43 tests；ExpressionNumberField
  v2 prop 19 tests；ShellDialog/HoleDialog 默认 false flag 接线（legacy 不变）。
- viewer selection adapter 35 targeted tests（经包入口导出；选择权威不变）。

### 工具与冻结

- `scripts/check-modeling-freeze.mjs`（B1-NAMING-FIX 后）：**32 模块 + entry**
  导出面 sha256
  `7a5962352a0f6914f02039200edcfc1a8be40c05f37d2e96880c000ab6f789cd`；
  manifest `modeling-contract/1`，manifest 文件 SHA-256
  `af2aaed40f8e4b690ed84c51511d7a9f46ef4053144c934355a23a2f8c705e9e`。
  B1 切片时点为 `2b8894bb...`/`51c27660...`；B0 时点为 31 模块 /
  `5d96a8ce...` / `22f173cd...`。三套 node:test（modeling-freeze /
  contract-bundle / contract-freeze）INT 合计 **27/27 PASS**（历史记录时点）；
  本修复后三个检查脚本单独执行均 exit 0。
- `scripts/check-contract-freeze.mjs`：RPC `LubanFeatureRpcInterface` 1.87.0 /
  `LubanRpcInterface` 1.1.0 未变；IPC `LubanIpcInterface` 1.1.0；freeze manifest
  文件 SHA-256 `67b6690d0e6fdbf99fa3438672250d09b557c9217baabaad5ca9afdd9d4dbfc1`。
  **（以上为 B1-NAMING-FIX 历史时点。）2026-12-07 DOCS-CLEAN3 clean bundle 当前（R1/R1-FIX 时点保留）**：
  `check-contract-freeze` PASS（Feature RPC **1.88.0** sourceHash
  `sha256:b284cad9…`；legacy 1.1.0 / IPC 1.1.0 未变）；`check-modeling-freeze`
  PASS（33 modules `35b19c43…`；manifest `24875080…`）；`check-contract-bundle
  --mode ci`/`--mode release` 均 PASS（clean bundle `15c234d9…`，source
  `0e04e95d…` clean；R1 clean `745410db…`/`36df28a2…` 与 R1-FIX dirty
  `37a9504c…` 为历史）；`verify-capability-ledger` PASS
  （文件 `7a2e856a…`、sourceHash `8145bb57…`）。
- `scripts/map-harness/run-all.mjs`：23 suites/311 cases，25/25 PASS（记录时点，
  INT 未复跑）。
- `docs/contracts/contract-bundle.json`（B1-NAMING-FIX 后重生成）：`--mode ci`
  PASS；bundle 文件 SHA-256
  `8874ccd9f26c8b06966cc47a3a20b8db6b37c50bb2edde6dc0a6138a023252f2`；但
  `source.dirty=true`（bundle 生成源为 dirty 工作树，生成时记录
  `dirtyEntryCount=192`，该计数不稳定）。B1 切片时点为 `398cb776...`/
  `dirtyEntryCount=186`；B0 时点 bundle 为 `11b3cb59...`/`dirtyEntryCount=165`。
  INT 实测 `--mode release` 因 dirty 被拒
  （exit 1）。**release 模式要求干净提交后重生成 bundle，dirty bundle 会被拒绝。**
  **2026-12-06 B0 批准回写后复跑**：`check-modeling-freeze`/`check-contract-freeze`/
  `check-contract-bundle --mode ci` 仍全部 PASS（exit 0）；三个冻结文件 SHA-256 未变
  （docs 回写不在冻结算子输入内）；`source.dirty=true` 警告仍在。
  **2026-12-07 clean commit 后**：`source.dirty=false`、`dirtyEntryCount=0`，bundle
  `a59829b6…`；`--mode ci`/`--mode release` 均 PASS（clean commit 未 push/未
  release）。上述 B1-NAMING-FIX 时点 bundle 记录保留为历史。
  **2026-12-07 R1 后 clean bundle（DOCS-CLEAN2 历史；已被 DOCS-CLEAN3 取代）**：
  Feature RPC 1.88.0 的 clean commit `36df28a2…` 上重生成 `745410db…`
  （`source.dirty=false`、`dirtyEntryCount=0`；`--mode ci`/`--mode release`
  均 PASS；未 push/未 release）；R1-FIX 工作树 `37a9504c…`
  （`source=df1a8c8c…`、`dirtyEntryCount=25`）与上述更早时点均为历史。
  **DOCS-CLEAN3 当前**：clean commit `0e04e95d…` 上重生成 `15c234d9…`
  （clean；ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push
  （HEAD=origin=06cb818307）、未 release）。

### 独立复核链与 P2 债务

T1-I（4 P0/3 P1）→ T1-N/T1-O 修复 → T1-R（新 P0/P1）→ T1-S 修复 →
T1-T（2 P1）→ T1-U 修复 → T1-V 独立复核：未发现 P0/P1 → T1-Y 新增
`workspace.ts`（52 初始用例）→ T1-AA 复核 → T1-AB 修复 5 P1（shared 记录时点
1303 tests；INT 时点 1363（非当前；最终见 §1 的 1620）；
workspace/selection 硬化到 `map-typed-workspace-selection/2`）→ T1-AC lint
0 errors / 0 warnings → **T1-AD 独立复核：未发现 P0/P1**。

T1-V 保留的 P2 债务（不阻塞 shared 契约自检，但 backend 接线前必须处理或显式接受）：

- `RefScope` 的 `changesetId`/`namedVersionId`/`configId` 仍只做非空校验，未做完整
  格式/唯一性校验；
- query 反向 adapter 可能产出 query 解析器拒绝的 ref，必须结构化失败，不得半成功；
- `gs-protocol.parseGsJsonValue` 未拒绝 sparse array / `Date` / `Map` 等非 plain JSON 值。

T1-AD 保留的 P2 债务（同样不阻塞契约自检，但必须登记而非静默）：

- `persistentRefToSelectionRef` 反向恢复时静默丢弃
  `mateConnector.ownerFeatureInstanceId`；owner lineage 不得依赖该反向适配器；
- `makeSelectionDomain` 缺省 `configContext` 未归一（`undefined` 与
  `{mode:"default"}` 混用），`domainKey` 与 `configsEqual` 的语义不一致；
- `toDisplayText` 在 7 个模块（`config`/`expression-v2`/`gs-protocol`/`mate`/
  `metadata`/`param-eval`/`sketch-ir`）重复，畸形值的错误文本随实现变化；不得把
  错误文本当作稳定契约；
- root shared `export *` 下 modeling `SketchExternalRef` 被 RPC 同名导出遮蔽
  （既有问题，非本轮引入）；
- ~~`docs/contracts/contract-bundle.json` 仍 `source.dirty=true`~~ **2026-12-07 关闭**：
  已在 clean commit `728ae63aab` 上重生成 `a59829b6…`（clean，ci/release PASS；
  clean commit 未 push/未 release）。

格式项 F-01..F-05：**Owner 已批准（2026-12-06，owner-acting ARB，非独立 ARB/Legal），
但未格式冻结/未落地**（不因 T1-V/T1-AD 复核通过而自动实现）。仍待实现/裁决的非格式项：
`insertFeature` definition/trust gate、定义 query 能力对账、可选输入语义、
`historyPosition` 0/1-based；mate/metadata/Interop 本地 `isOpaqueId` 尚未全量统一到
identity 严格规则；`QuerySpec` 的 `geometryOpId`/`toolId` 等字段未纳入 opaque ID 规则。

### 设计/决策

- `AG1-CONTRACT-HARDENING-2026-12-06.md`：1 Critical+9 High 决策。
- `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`：Sketch 实现级
  ADR（**Owner approved 2026-12-06**；DRAFT 文件名保留为历史标识；非独立
  ARB/Legal、未格式冻结、未 release/Gate）。
- `AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`：BIS schema/迁移/backend 模块。
- `AG1-IMPL-DESIGN-{NAMING-PARAMS,SKETCH-QUERY}`、AIRR 红队 36 findings。
- `CONTRACT-FORMAT-DECISIONS-2026-12-06.md`：F-01..F-05 格式决策包。Owner
  2026-12-06 已按推荐批准（ARB 为 owner-acting，非独立 ARB；Legal 未参与且无相反
  结论）；**批准不等于格式冻结/实现授权/真栈证据**。F-04 的 D-08 B 方向已在
  `reference-target.ts` 实现，`workspace.ts` 的 workspace/selection 契约也已落地
  （T1-Y/T1-AB），但都不是格式冻结。

### 2026-12-06 后续 B0 决策层批准（docs-only）

- `AG1-B0-NAMING-SCHEMA-MIGRATION-2026-12-06.md`：**Owner approved 2026-12-06**
  （B0 schema/迁移设计 + D-B0-01..08 推荐组：additive `LubanCAD 1.0.4`；随机
  `mig_`+128-bit；B1 不 GC；按需 `TopologyBinding`；additive `retiredUndo`；首次 v2
  写显式 `DocumentIdentity`；workspace 删除保留 ledger + `workspaceDeleted`
  tombstone）。私有 schema/迁移评审、shared 缺口 G-01..G-16、X-11 与 paired release
  仍是 B1 门。
- `AG1-B0-PARAMS-SCHEMA-ADR-0020-2026-12-06.md`：**部分批准**——P-1 选择 **A**
  （legacy `type:"any"` 只读透传、新写拒绝、v2 数值上下文拒绝、含 Any 文档可升级
  v2 且 Any 行 `legacyReadOnly`）；ADR-0020 边界修订批准。**P-2..P-8 未批准，
  仍为 B1 实施门。**
- `AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md`：**Owner approved 2026-12-06**
  （Q-1 勘误：唯一 `PersistentRefV2`、`OutputRef` 走 `ReferenceTarget`；Q-2 CH-Q2
  规则）。Q-7/N-4/Q-6、X-11、私有 resolver/schema 评审仍是 B1 门。
- `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md`：**Owner approved 2026-12-06**
  （B0-OD-01）；AIRR-SKETCH §0.4 修订生效。X-05/X-11/S-4/AT-12/NR-008/009/010/
  conic 仍是 B1 实施门；X-05 关闭前 A8/A10 不得 PASS；AT-12 未给数值前
  Not Runnable/No Pass。
- `D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md`：**部分批准**——仅 B0 硬不变量
  批准为首切片门（flags-off 零额外 RPC/IPC/WS/tile/写/draw/listener；pick/hover 零
  服务端调用；取消 ≤100 ms 且零半写；冷开 target/head 不变）；绝对候选预算数值
  待首个生产构建基线后确认；OD-06 仅部分批准。**E-01..E-07 已由 N9C 在隔离栈
  运行：E-01/E-02/E-03/E-05 PASS、E-04/E-06/E-07 PARTIAL（见 AIRR §14.5）；
  D-I 性能测量本身仍 not-run，不得据此宣称性能达标。**
- **2026-12-07 DOCS-X31 收口（取代 DOCS-FINAL3 OPEN 表述）**：pre-M3 1.0.4
  文档 `SCHEMA_PRE_M3_104_UNSUPPORTED` 定为 recreate-only（X-30；不构建
  in-place repair，旧文档重建）；`v2-fields.ts` 校验语义由独立
  `check-rpc-validator-freeze` gate 覆盖（X-31 关闭）；
  `applyLubanCad104Migration` 非跨阶段 all-or-nothing 登记为 X-32 accepted
  residual（仅支持 CLI/staged）。
- **以上批准均为 docs/决策层**：不是独立 ARB/Security/Legal、不是格式冻结/实现完成/
  release/Gate；许可项仍 blocked；本地 clean commit `728ae63aab` 已创建但未 push/未
  release；contract bundle 已在该 clean commit 上重生成 `a59829b6…`（ci/release PASS）。
  本文件所列 shared 契约层实现状态不因这些批准而改变。

## 2. 未做（硬边界）

- B1-NAMING-SHARED 只完成 shared additive 契约（`PersistentRefV2`/scope/
  `TopologyBinding`/legacy）；未接 RPC、backend BIS 身份写回、resolver、
  preflight 或真栈，G-01..G-16 未全部关闭；
- G7 `migrate-lubancad` 完成 StandaloneDb 的**文档版本维护**子集
  （1.0.3→1.0.4 schema/current 记录/stableId 回填 + 本地文件备份/恢复）与
  **M1 NAMING 数据迁移子集**（有证据的 feature/body `NamedRecord`/
  `LegacyNameMapping`、有 id-map 证据的 face/edge/vertex `TopologyBinding`；
  其余保持 legacy-unresolved）；
  M2 `Feature.params`→`ParamsEnvelope`（显式 `paramsV2`）与 M3 sketch
  `SketchDesign`（显式 `sketchV2`）已由独立 StandaloneDb 切片实现；
  P-3 变量整表→`VariableTable`/`VariableRow`、P-4 文档级双层 paramsVersion、
  region/SketchOutput 派生输出、Part/composite PartId、BriefcaseDb checkpoint/
  远端备份、产品迁移命令/操作 UX 与用户提示、RPC/paired release、真栈 e2e
  均未做；报告中的 unmapped 仍是 legacy 只读；
- B1-PARAMS-SHARED 只完成 shared 的 **P-1=A** 契约/校验/投影与负例；
  B1-PARAMS-BACKEND 只完成私有 backend 的 P-1=A 数值门与 additive 1.0.4
  ParamsEnvelope/VariableTable/VariableRow 最小映射/StandaloneDb 测试；P-2..P-8
  未实现，web v1 类型门、RPC 接线、产品路径切换、变量表迁移（P-3）、双层
  paramsVersion（P-4）、paired release 与真栈证据未做；
- B1-QUERY-SHARED/FIX/FIX2 只完成 shared 的 **Q-1/Q-2 契约/校验/负例**；
  **B1-QUERY-BACKEND-ANCHOR 完成了私有 backend 的 resolver/preflight/写回重查
  StandaloneDb 第一切片**（ID-first anchor、TopologyBinding、materialized
  OutputRef companion、Query Variable anchor-only、selection cardinality/
  identity filters、legacy dual-read 归一；失败/写回 stale 零写）；Q-7 新
  RPC/ADR、N-4 BIS/schema/迁移、Q-6 前端候选收敛、X-11、QueryEngine/GS/op-local
  runtime、复合锚点推导、preview/compile、真实栈/迁移/配对发布均未做；
  **preview 未实现**：shared 无 preview/compile API、无 preview 零写路径，
  `parseQueryNodeIdV2` 拒绝 `preview:` nodeId，AIRR A9 的 preview 要求仍 open；
- R1 已 bump `LubanFeatureRpcInterface` 到 **1.88.0**（仅 shared DTO additive v2
  字段）；**R2-BACKEND 只完成私有 backend handler 的消费/校验/门禁**（默认 off、
  v2 写 fail-closed、读投影仅 enforce+声明 1.88）；**R2-WEB 只完成 apps/web
  的只读消费/校验/显示**（v2 编辑禁提交；合法 body v2 元数据可作为只读
  选择元数据进入 store；selectionSet/undo/写载荷仍只认 legacy id）。默认路径
  产品行为逐字不变；不能据此宣称 RPC/产品行为已变更、已发布或已配对；
- 未实现 NamingService/QueryEngine/Solver/GS/BIS 的产品持久化与真实栈；
- 未发布、未做 StandaloneDb/真实栈 e2e；RPC 契约版本已在 R1 bump 到 1.88.0
  （1.87.0 记录为历史；backend handler 默认 off、web 只读消费；真栈组合与
  paired release 未做）；
- contract bundle 已在 clean commit `0e04e95d…` 上重生成（`15c234d9…`，clean，
  ci/release PASS），clean commit 已 push（HEAD=origin=06cb818307）、未 release，
  仍不能作为 release 证据
  （`728ae63aab`/`a59829b6…`、`36df28a2…`/`745410db…` 为历史 clean 时点）；
- 既有 sanitized 私有后端只读静态扫描（源码/dist/artifact）为 **0 处 modeling
  runtime symbol 导入**；本 INT 未复跑（私有仓不在本仓），需在 clean commit 上
  复跑，未复跑前不当作最终证据；
- 源码 RPC 为 **1.88.0**（2026-12-07 R1，ADR-MAP-16 DRAFT；1.87.0 记录为历史）、
  本地 artifact 为 **1.86.0**、已发布 artifact 为 **1.85.0**（2026-12-06 时点；
  本轮未重新验证产物）；重建产物到 1.88 是发布硬前提（详见
  `BACKEND-CONTRACT-HANDOFF-2026-12-06.md`）；
- N3C/N3D/N3E 的 public core/editor/web blocked-capability 门已实现并通过定向测试；
  native 运行时握手已实现（X-07 退出项），但 **X-07 例外保持 open**；N9C 隔离栈
  完成 N3B narrow 真栈 PASS；G3（2026-12-07）完成 N3C 握手正向/缺失与 N3E
  editor IPC 门真栈 PASS；N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口
  （getMassProperties/updateElementGeometryCache/generateElementGraphics）真栈、
  发布产物/托管 native CI/进程内 `_nativeDb` 旁路未做（N7-FIX3 已补齐 public
  core 非 op BRep 入口），S-11 未关闭（见
  `PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`）；
- CC-1 运行时写者门只在 shared 层；ADR-MAP-15 已于 2026-12-06 批准，但
  schema/迁移评审与 X-05/X-11 处置仍未完成；N-2 GS 交接未接线；
- `reference-target.ts` 只是 shared 边界/适配器，未进入 RPC/backend/产品路径；
- `workspace.ts` 只是 shared 契约/适配器，未实现 session host/viewport/store/RPC/BIS
  持久化，也未接 web/viewer 产品路径；
- 私有后端、内核/求解器、STEP/InterOp/OCCT/Slvs 许可仍 blocked；
- G0 NO-GO、G1 formal 0/15、Stage 1 未启动不变。

## 3. 下一步（需 Owner/私有仓）

1. **Owner 已于 2026-12-06 批准 ADR-MAP-15 与四份 AIRR（OD-01..OD-05；非附条件，
   owner-acting）**。实施按 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` 逐域执行
   （身份 → 参数 → 查询 → 草图；依赖见该计划），不得一次性全开；**参数域仅
   P-1=A shared 切片已实现（B1-PARAMS-SHARED）；P-2..P-8、web/backend 类型门、
   schema/迁移与配对发布仍是 B1 门**；每域仍需
   schema/migration/ADR、私有仓评审、回滚与真栈计划。F-01..F-05 已由 Owner
   2026-12-06 按推荐批准（owner-acting ARB，非独立 ARB/Legal），但**不等于格式
   冻结/实现授权**；落地仍需 paired version bump/release 与 backend 实现；
2. 在私有 backend 按 `BACKEND-CONTRACT-HANDOFF-2026-12-06.md` 与
   `AG1-BIS-SCHEMA-BACKEND-DESIGN` 实现 NamingLedger、params v2、query resolver、
   feature/GS、写者门，并先处理 T1-V/T1-AD P2 债务；后端契约实现现在可规划，
   但不得在 schema/migration/ADR 未评审前写产品代码；**params v2 的 P-1=A +
   additive 1.0.4 最小持久化切片已实现（B1-PARAMS-BACKEND），RPC/产品路径/
   迁移/配对发布仍未做**；
3. clean commit `0e04e95d…` 已创建并 push（HEAD=origin=06cb818307；bundle source
   在 origin 历史），contract bundle 已重生成 `15c234d9…`（ci/release PASS）；
   下一步配对 shared → backend → web 发布；真实栈 e2e/StandaloneDb；clean commit
   未 release 前仍不是 release 证据
   （`728ae63aab`/`a59829b6…` 与 `36df28a2…`/`745410db…` 为历史 clean 时点）；
4. 许可与 Stage 1 另行推进，不以本轮 shared 代码或 Owner 批准替代；OD-06 D-I
   原 Pending，**2026-12-06 后续仅部分批准 B0 硬不变量，绝对数值仍 Pending**；
   不得宣称性能达标。B0-NAMING/QUERY/SKETCH 与 PARAMS P-1/ADR-0020 已获 Owner
   批准，但 B1 实施门（schema/migration/private review、X-05/X-11、S-4/AT-12、
   NR-008/009/010、conic、paired release）仍未完成。
