# R0 Allowlist 与 R1 共享契约重构切片计划（2026-12-14）

> **状态：R0 执行记录（Owner 2026-12-14 已确认按推荐决策进入 R0/R1）；ARB/CCB 未签。**
> 本文件落实 [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md)
> 的 R0：现有代际标识符 allowlist、22 legacy FeatureType → 17 canonical definitions 映射、R1 切片与门。
> **不是实现完成、不是接口冻结、不是发布**；本轮未改产品代码、未 push/tag/release。

## 1. Owner 确认（2026-12-14）

Owner 通过选项确认：**按推荐决策进入 R0/R1**——definition-first、RegionRef ID+signature
（revision/designHash 仅溯源）、17 canonical definitions + 22 legacy 读映射、2.0 paired
重命名、一个读模型/命令/undo、旧文档只读不迁移。该确认是架构方向确认；ARB/CCB/QA 签字、
发布凭据与真栈证据仍须真实取得。

## 2. Allowlist 规则（P0-11 过渡）

1. **冻结现状**：目标规则是当前树所有 `V1/V2/V192` 标识符（类型、模块、文件、开关、错误码、
   测试 ID）只减不增。**R1-0 的实际冻结面已按 Owner 2026-12-14 收窄为 AST/JSON/路径名；
   config/YAML/shell/HTML/CSS/env 等内容延后 R1-5**（见 §5.1）。新代码/新文件不得新增代际命名。
2. **允许的数字版本**：`interfaceVersion`、`paramsVersion`、`schemaVersion`、`requestVersion`、
   发布 tag/artifact 版本、官方 iTwin `*-v2.json` 外部规格；历史文档中的代际叙述不改写。
3. **清退**：R1–R3 按切片删除/改名；每个切片必须减少计数，不能“先新建 V3”。
4. **唯一兼容面**：X-41 旧文档只读解码器；目标命名 `LegacyDocumentRead`/`ReadOnlyDocument`。
   离线迁移若获 Owner 另批，是数据操作，不是运行时兼容面。
5. **执行门**：R0 只冻结/登记，不把现有文件追溯判为 P0 违规；若某命名在 R1 后仍无法清退，
   按 P0 例外登记 owner/期限/退出计划。

### 2.1 当前代际标识符基线（只读统计，2026-12-13/14）

| 面 | 计数 | 说明 |
|---|---:|---|
| shared V2 命名文件 | 18 | `identity-v2.ts`、`query-v2.ts`、`expression-v2.ts`、`v2-fields.ts`、`history-sketch-owner-v192.ts` 等 |
| shared 导出 | 340 V2 / 248 V1 | 非测试 export 声明 |
| web V2 命名文件 | 138 | `sketch-v2-*`、`SketchV2*`、`rpc-v2-*`、e2e/config 等 |
| web 本地 V2 导出 | 654 | 本地 export 声明 |
| web 双代分支 | ~166 | `kind ===/!== 'v2'` 等 |
| e2e V2 标识符 | 20 文件 / 502 匹配 | 迁移/退役时逐 spec 登记 |
| scripts/configs | 20 V2/V1 脚本、20 V2 Playwright config、184 V2 环境/配置名 | 部署/测试一次性改名 |
| 产品代际 V3 | 0 | 统计为收窄前审计；当前 R1-0 baseline V3=18（17 个 pitr version 变量 + 1 个 e2e 测试字符串），config 内容延后 R1-5 |

> 统计口径与完整清单见 [架构评审登记册](ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md) 的 NAMING 评审；
> allowlist 的逐文件清单在 R1 各切片执行时生成并审查，不在公开仓写入私有路径/源码。

## 3. 22 legacy FeatureType → 17 canonical definitions

| # | Legacy FeatureType | Canonical definition | 说明 |
|---:|---|---|---|
| 1 | extrude | `extrude` | 含 faceExtrude profile-source |
| 2 | revolve | `revolve` | |
| 3 | sweep | `sweep` | |
| 4 | loft | `loft` | |
| 5 | booleanAdd | `boolean` | operation=add |
| 6 | booleanSubtract | `boolean` | operation=subtract |
| 7 | booleanBodies | `boolean` | body scope 变体 |
| 8 | splitPart | `splitPart` | 多输出 |
| 9 | hole | `hole` | |
| 10 | pattern | `pattern` | |
| 11 | featurePattern | `pattern` | feature scope 变体 |
| 12 | mirror | `mirror` | |
| 13 | featureMirror | `mirror` | feature scope 变体 |
| 14 | transform | `transform` | |
| 15 | fillet | `fillet` | |
| 16 | chamfer | `chamfer` | |
| 17 | shell | `shell` | |
| 18 | draft | `draft` | |
| 19 | moveFace | `moveFace` | |
| 20 | faceExtrude | `extrude` | profile source=face |
| 21 | cPlane | `plane` | rowKind=plane，不是 feature 定义 |
| 22 | twistExtrude | `twistExtrude` | 复用 `TwistExtrudeParams`；补 definition/B row/UI/evaluator/native |

**计数**：22 legacy 名称 → 17 canonical definitions（16 个 F1 映射定义 + twistExtrude）；
5 个重复名称合并进 4 个定义；`cPlane → plane` 是 rowKind/命名映射，不是第二定义。
F1 33 = 16 已映射 + 17 未建模接口（其中 5 个非 FeatureOp、1 个排除，11 个候选 feature 缺口）。
旧文档通过 `Legacy*` 只读映射读取旧名称，不保留旧写定义。

## 4. R1 共享契约切片

> 顺序：identity/history/command 底座 → FeatureDefinition/Sketch → 生成链 → 命名→web/backend/e2e。
> 每个切片独立分支、独立评审、独立回滚；禁止 shared-only 合并；backend 配对先于 web 发布。

| 切片 | 内容 | 主要文件（shared） | 依赖 | 退出/证据 |
|---|---|---|---|---|
| **R1-0** | allowlist 冻结、逐文件清单、naming lint | 本文件 + `scripts/` | Owner 确认 | **已实现（本分支，待独立复核）**：`check-naming-allowlist.mjs` + baseline（479 files/27,293 tokens，按 V1/V2/V3/V192 分代冻结）+ 9 项 test + CI 阻断；只减不增 |
| **R1-1** | identity/refs 底座：`identity-v2.ts→identity.ts`（旧→legacy-identity）、`query-v2.ts→query.ts`、一个 `PersistentRef`/`RegionRef` union；碰撞名 `Unpinned*`。拆为 **R1-1a**（identity/refs 命名与模块合并；[AIRR-R1-1A-IDENTITY-REFS-2026-12-14](AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md)，Proposed，待 Owner/ARB/CCB）与 **R1-1b**（query 持久化迁移，另立 AIRR，当前 blocked） | `modeling/identity*.ts`、`query*.ts` | R1-0 | build/test；refs 契约；无 V2 标识符（新代码）；backend/web 同批迁移 |
| **R1-2** | history/command/read 底座：一个 `HistoryRow`（owner union + sketch output）、`InputEdge`/`OutputPort`、一个 `FeatureCommand`/receipt/undo；合并 `HistoryRowV192`/`HistoryPortV1`/`command` 重复 | `history-*.ts`、`command.ts`、`feature-executor.ts` | R1-1 | preview=commit planDigest；undo/零写契约测试；reference executor 移出 production |
| **R1-3** | Sketch 语义：RegionRef ID+signature/live+pinned、plane/face ref + imprint、vertex-centric design + semantic designHash、solve input/result/view + preview、idempotency/undo | `sketch-ir.ts`、`v2-fields.ts`（拆分）、`identity*` | R1-1/R1-2 | 草图编辑→下游重算 e2e；旧文档只读回归；零写负例 |
| **R1-4** | FeatureDefinition 单一源：17 canonical definitions + 22 legacy 映射；生成 manifest/TS/zod/forms/DSL/GS/AI/registry；22/22 legacy 映射验证 | `feature*.ts`、`feature-manifest*`、`opDsl.ts`、`gs-*` | R1-2 | 17/17 定义一致；生成物 `--check`；无手写第二源 |
| **R1-5** | 命名清退/生成物：V2→canonical 全仓 rename（含 web/e2e/config）、OpenAPI/bundle/freeze/ledger/manifest 重生成、naming lint 阻断 | shared + docs + scripts + web/e2e | R1-1..4 | 0 新增代际；生成物一致；web/backend 配对；真栈 E2/E3 |

**R1 门**：每个切片 shared build/test/lint（lint 既有 8 个 pre-existing 错误登记）、生成物 check、
当前树无新增代际命名、跨仓配对/回滚；R1-3/R1-4 触碰 iModel/RPC/schema 时必须真栈 E2/E3。
**当前禁止**：R1 未完成前不得继续把功能补在旧两代模型上；S4/S5 功能实现暂停。

## 5. 外部消费者/阻断项

| 项 | 状态 | 处置 |
|---|---|---|
| `LubanRpcInterface` 1.1.0 外部消费者 | **未知/未枚举**（公开仓无直接调用；私有/外部客户端清单缺） | R0/R1 先枚举；未枚举前不删除、不改名；不作为 2.0 破坏面 |
| 私有 backend 对 shared 的消费 | 以 `link:` 消费；本地配对 | R1 每切片私有配对分支 + build/test；不写私有路径/源码到公开仓 |
| 旧文档只读（X-41） | 必须保留 | R1-3/R1-5 回归矩阵；只读解码器，不迁移/不写 |
| 1.92 回滚对/2.0 发布 | 未建立 | R1 切片不发布；R5 发布门另行取得 |
| 真栈/QA | R1 切片按需 E2/E3 | 未执行写“未执行”；独立 QA 不代签 |

## 5.1 R1-0 执行记录（2026-12-14；范围收窄后）

> **Owner 决策 2026-12-14：收窄 R1-0。** 独立复核连续发现启发式 YAML 多行/flow 边界无法正确判定，
> 根因是缺少真正 YAML parser；因此 R1-0 只冻结 AST/JSON/文件名/目录段，YAML/shell/HTML/CSS/env
> 的**内容**扫描延后到 R1-5（需经 AIRR/依赖评审引入 YAML parser）。这是**已登记的覆盖缺口**，
> 不是完整 config freeze，也不得据此宣称全部命名已冻结。独立复核已于 2026-12-14 对收窄范围
> 返回 PASS（技术复核，不替代 Owner/ARB/CCB/QA 签字）；R1-0 已 squash merge 到本地 main
> `edb1edf83c`，未 push/tag/release。

- **路径面**：整个仓库的每个文件路径目录段/文件名计入（包括新顶层 `V2/`、
  `luban-cad/packages/*/src/V2.ts`、只含 lockfile 的 `V2-lockonly/`）。排除规则：
  - 任意层级的 vendored/依赖/构建名：`itwinjs-core`、`.claude`、`.superpowers`、`dist`、
    editor `lib`、`node_modules`、`coverage`、`test-results`、`.git`；
  - **仅顶层**的历史/构建目录：`docs`、`build`、`out`、`dist-backend`、`bench-out`。
  因此 `apps/web/src/docs/V2.ts`、`src/build/V2.ts`、`src/out/V2.ts` 这类源码目录仍计入。
  路径计数不依赖文件内容，lockfile/generated/own-file 所在目录仍被冻结。**内容扫描覆盖全仓
  TS/JS-family code + JSON**（同一排除集之外），不再受旧 roots 列表限制；排除文件使用精确
  相对路径，不按 basename。`--root` 仅用于测试/受控子集。
- **TS/TSX/JS/JSX**：workspace TypeScript AST 统计 Identifier/PrivateIdentifier/模板表达式文本
  （含 `${}` 前后文本、tagged template、**type-level TemplateLiteralTypeNode**）任意位置；
  字符串统计精确小写 `v1/v2/v192`、
  `rpc-v2/`/`persistent-ref-v2/` 错误码，以及任何无空白字符串中的 generation atom（dotted/kebab/
  lowercase，如 `V2.5Helper`/`sketch-V2`/`v2.5`）；带空格 prose 不计。小写 camel
  `v2H19`/`v3H19` 计入；裸 `v2`/`v3`/`v2ray`/`dev2` 不计。小写 v3 只在 AST 判别位置
  （kind/version 字面量类型、属性/类字段/JSX prop/表达式容器、as const/包装、switch/case、比较）
  计入；运行时/type-level 模板文本同样按所在上下文判定。type-level wire context 包括
  PropertySignature（interface/object type 的 `kind`/`version` 等）和 `Kind`/`Version` 等
  type alias 判别联合；普通 type alias/非 wire property 的 `'v3'` 不计。普通 TS 测试 ID
  `'v3'` 不计。注释、JSX 文本、SVG path 字符串不计数。
- **TS/TSX/JS/JSX**：workspace TypeScript AST 统计 Identifier/PrivateIdentifier/模板表达式文本
  （含 `${}` 前后文本、tagged template、**type-level TemplateLiteralTypeNode**）任意位置；
  字符串统计精确小写 `v1/v2/v192`、
  `rpc-v2/`/`persistent-ref-v2/` 错误码，以及任何无空白字符串中的 generation atom（dotted/kebab/
  lowercase，如 `V2.5Helper`/`sketch-V2`/`v2.5`）；带空格 prose 不计。小写 camel
  `v2H19`/`v3H19` 计入；裸 `v2`/`v3`/`v2ray`/`dev2` 不计。小写 v3 只在 AST 判别位置
  （kind/version 字面量类型、属性/类字段/JSX prop/表达式容器、as const/包装、switch/case、比较）
  计入；普通 TS 测试 ID `'v3'` 不计。注释、JSX 文本、SVG path 字符串不计数。
- **产品 JSON**：fixture/corpus/.auth、tsconfig*、CHANGELOG、lockfile 除外；扫描对象 key/value、
  数组元素、顶层字符串，嵌套 wire 上下文继承；key 名（含空格的 key）按 identifier 计数；
  `kind/version(s)/mode(s)/type(s)` 判别 key 的 `"v3"` 计入。JSON value 仍按无空白字符串/prose
  策略（`"v3"` 在非 wire key 下不计）。
- **明确延后（R1-5）**：**所有非 TS/JS-family 代码、非 JSON 内容**不扫描（YAML/shell/HTML/CSS/
  PowerShell/`.conf`/`.template`/Markdown/TOML/XML/env/Dockerfile 以及 `.vue`/`.svelte`/`.mdx`
  等其他源码格式；其路径名仍计）。因此 config 内容或 Vue/Svelte/MDX 组件里的 `V2`/`v3` 等在本
  切片不冻结；R1-5 必须用受评审 parser 补齐并重生成 baseline。R1-0 的 `covered` 仅指
  TS/JS AST + JSON + 路径面，不得写成完整命名 freeze。
- `--check`（默认）拒绝新文件或分代计数增加；`--update` 默认拒绝任何增加，只有显式
  `--allow-increase <reason>` 才写新 baseline 并记录 `updateReason`。baseline 无时间戳、键按码点
  排序，重复生成逐字节一致。文件重命名后若仍保留代际 token，会按新文件被拒绝；R1 切片应清退或走
  带 reason 的评审更新（无隐式 rename 豁免）。
- baseline：`scripts/naming-allowlist-baseline.json`（schema 2；479 files / 27,293 tokens，
  2026-12-14 收窄后当前树；updateReason 记录：type-level PropertySignature/type-alias
  Kind/Version wire context；lowercase v3 context-scoped）。V3 共 18 个：17 个
  `pitr-drill.mjs` 的 `bodyV3`/`versionV3`/`v3Record`，另 1 个 e2e 测试字符串；不是产品代际
  命名，一并冻结，禁止新增。
- 单元测试：`scripts/check-naming-allowlist.test.mjs`（9/9，覆盖 AST/JSON/文件名/目录/非代码内容延后/
  排除目录/缺失根/分代 V2→V3/baseline 元数据/增加拒绝/确定性/CLI）；CI 已加入 `--check` 与 test。
- 不含 docs 历史文档；数值 `interfaceVersion`/`paramsVersion` 等不匹配；本规则是 R0 过渡门，不是 P0 例外。
- **阻断依据**：P0-11（`docs/DEVELOPMENT-RULES.md` v1.2）+ Owner 2026-12-14 确认按推荐进入 R0/R1；
  ARB/CCB 未签，本门不替代接口冻结或发布门。独立复核通过前不得合并。

## 6. 不宣称

- 不宣称 R0/R1 已完成、架构已冻结、CCB/ARB/QA/Legal 已签、接口已冻结或已发布。
- 不宣称 17 canonical definitions/22 映射已实现；本文件是执行计划与 allowlist，不是代码证据。
- 不宣称旧文档迁移已批准、1.92 回滚对存在、2.0 配对产物/发布已发生。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。
