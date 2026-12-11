# ADR（Draft）— P1-A Text 字形 / 字体 provider

- 标题：P1-A Text 字形/字体 provider（OpenType 解析/整形、字体资产、单一权威、
  确定性轮廓、worker 隔离、失败与许可）
- 日期：2026-12-08
- 版本：Draft v2（2026-12-08 强化：候选栈、字体许可登记、SK-C20 证据缺口）
- 状态：**Draft / Pending Owner/ARB/Legal/Security；不是批准、不是实现授权、
  不是证据、不改变 Gate。**
- 关联：`AIRR-P1A-S4-ENTITIES-2026-12-08.md`（C20 Text）、
  `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R2：Text in-scope，底座必须
  提供 glyph/font provider）、`docs/parity/phase1-parity-matrix.json`（SK-C20）、
  `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`（SK-C20
  reviewed/not accepted）、`docs/architecture/PHASE-1-FONT-AND-GLYPH-LICENSE-REGISTER-2026-12-08.md`
  （候选库/字体/许可登记，Draft）
- 影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 许可：**字体文件/解析器/整形器/清洗器许可必须独立 Legal 评审**；本 ADR
  不选型、不引入依赖、不构成任何许可结论。候选与“待 Legal 核实”项见
  `PHASE-1-FONT-AND-GLYPH-LICENSE-REGISTER-2026-12-08.md`。

> **状态语义**：本文所有“提议/候选/草案”均不是批准、不是实现授权、不是冻结。
> “候选”不等于选型；“上游声明的许可证标识”不等于 Legal 结论；“测试计划”
> 不等于已通过；任何实现/发布须另行 ADR/CCB/Legal/Release 门。
>
> **Gate 不变**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release.**
>
> **当前基座**：shared `text` kind、250 字符校验、`classifyTextGlyphContours`
> 轮廓校验存在；**没有字体解析器/glyph provider**；Text UI 仍 gated/未实现。
> Owner 2026-12-08（D-R2）已定 Text 在 Phase 1 in-scope；未 provider 时
> fail-closed，不静默。本 ADR 只回答“如何提供”，不宣称已实现/已选型/已许可。

---

## 1. 背景与范围

Onshape Text 在草图内生成可拉伸/标注/约束的文本几何；当前 XJ：

- `SketchDefinitionV2` 已有 `text` kind（text/fontName/fontSize/placement），
  250 字符上限；表达式显示 70 字符（UI 规则）；
- `classifyTextGlyphContours` 已定义 glyph 轮廓 -> profile 的校验接口
  （闭合/≥3 点/非自交/非零面积/稳定 edge token）；
- 但没有字体解析器、字体资产、glyph 布局、整形/缓存、worker 隔离或失败码；
- 继续把 Text 当 gated 会阻塞 21 实体/Region/特征上游；Owner 已定 in-scope。

本 ADR 范围：

1. provider 拓扑与单一权威；
2. 候选解析/整形栈与选择标准（不选型）；
3. 字体资产来源、CJK、许可登记联动；
4. 布局/轮廓/字形 token 契约；
5. 缓存、确定性、冷开/重放；
6. 失败码、字符/大小上限、资源配额；
7. worker 隔离与解析攻击面；
8. 审计、性能、回滚；
9. SK-C20 证据缺口与验收门。

非范围：具体选型/依赖引入/实现；表达式求值语义（属上游表达式引擎与 SK-C20
live）；用户字体导入的产品批准；导出/嵌入的最终法律条款；渲染管线（iTwin 仍是
唯一交互渲染底座）。

---

## 2. 决策驱动

1. **单一权威**：字形轮廓/布局必须由一个 provider 产生；前端预览不得成为
   第二套几何事实。
2. **确定性/可重放**：同一字体/文本/尺寸/样式在冷开、重算、导出时轮廓一致。
3. **fail-closed/不静默**：缺 provider、缺字体、缺字形、非法轮廓、超限均显式
   失败；不得静默换字体/截断/降级/假成功。
4. **许可合规**：字体文件、解析器、整形器、清洗器、WASM/native 分发与嵌入
   均需 Legal；本 ADR 只登记候选。
5. **安全**：字体是不可信输入；解析/整形必须在隔离 worker 中受限执行，
   无网络/无任意代码/有资源上限。
6. **1:1**：字体列表/默认/粗斜/翻转/文本框/表达式显示/失败以 W0-A `SK-C20`
   live 为准；未 accepted 不得标 `F`。
7. **P0-06**：Text 参数是事实，glyph 轮廓/Region 是派生；不得双存两份几何。
8. **P0-07/P0-08**：共享契约唯一；字体/许可/私有证据不进公共仓；native/WASM
   artifact 需 provenance/SBOM。

---

## 3. 提议决策（Draft）

| ID | 提议 | 理由 |
|---|---|---|
| T-01 | Text 为 P1-A in-scope；provider 必做；未 provider/握手失败时显式 `sketch/text-provider-unavailable`，不静默 gated | Owner D-R2 |
| T-02 | 单一 **server-side glyph provider** 产生权威轮廓/布局；web 仅预览/显示；若用同版本 WASM 预览，必须与 server 同一 artifact/同一输出，否则不得作为权威 | 避免双实现/双事实 |
| T-03 | 管线分离：**资产校验 → 解析（OpenType outline）→ 整形/布局（cmap/GSUB/GPOS）→ 轮廓提取/规范化 → 字形/edge token**；每阶段版本化 | 可定位失败/可审计 |
| T-04 | 解析/整形栈**未选型**；FreeType/HarfBuzz/Skia/opentype.js/fontkit/rustybuzz/ttf-parser/OTS 等仅为**候选**；许可证**待 Legal 核实**；不得据此断言许可结论 | Legal/安全/集成未决 |
| T-05 | 选型标准：许可证（待 Legal）、内存安全/加固、确定性、CJK/复杂脚本整形覆盖、无网络、可服务端部署、WASM 一致性、可审计/fuzz 记录、体积/维护/性能 | 评审框架，不是选型 |
| T-06 | 字体来源：内置受控 registry 为唯一权威；系统字体不作权威（环境差异/分发限制）；用户导入 Phase 1 默认关闭/另批批准；不得用系统字体静默顶替缺失 registry 字体 | 确定性/许可/安全 |
| T-07 | 字体身份 = `fontId` + 字体内容 SHA-256 + face index + 版本/家族/样式元数据 + 许可记录；registry 只追加/不可变；禁止路径查找 | 可复现/防篡改 |
| T-08 | 候选默认字体/字体集**未选定**；W0-A 观察到 Onshape 默认 Open Sans（reviewed/未 accepted）仅作候选线索，不是许可或产品决定；CJK 覆盖/子集化另评 | SK-C20/许可 |
| T-09 | 布局：字号/文本框/对齐/行距/换行/字距/连字/粗斜/双向翻转/表达式显示字符串按 SK-C20 live；provider 消费**已解析文本字符串**，不执行表达式求值 | 不与表达式引擎双实现 |
| T-10 | 轮廓：优先真实 font face 的 quadratic/cubic 轮廓；fill rule/孔洞/方向/单位换算/flatten 容差显式；不得用位图/Canvas 文本轮廓作权威 | 几何一致 |
| T-11 | 稳定 token：glyph/contour/edge token 由字体内容哈希+provider/registry 版本+布局配置+字形索引+轮廓序号+规范化几何派生；不得依赖内存地址/哈希表顺序；provider/字体版本变化使 token 失效并显式重绑 | 下游引用/Region/冷开 |
| T-12 | Profile：glyph 轮廓可经 `classifyTextGlyphContours` 成为 profile；闭合/≥3 点/非自交/非零面积；文本实体本身是否可 profile/约束按 S4-OUTPUT 与 SK-C20；不得为开放/非法轮廓伪造 Region | P0-06/诚实 |
| T-13 | 缓存：key = provider/registry 版本 + 字体内容哈希 + face + 精确文本码点 + 字号/样式/翻转/布局/flatten 配置；内容寻址/不可变；版本变化失效；冷开可重建 | 确定性/性能 |
| T-14 | 确定性：同输入同 artifact 同配置输出一致；跨平台只承诺容差内等价；不得随机/时间/环境依赖；conformance 向量验证 | 可重放 |
| T-15 | 失败码稳定、零写、无部分 profile、无静默 fallback；诊断含 fontId/哈希/glyph/码点/阶段/限额；日志不记录原始文本/字体内容/私有路径 | 诚实/隐私 |
| T-16 | 上限：250 字符（计数单位待 SK-C20）、70 表达式显示、字形/轮廓/点数/字体文件/字体数/时间/内存/并发配额均显式；超限拒绝不截断；数值 Pending Owner/安全/性能 | 资源/安全 |
| T-17 | Worker 隔离：解析/整形在专用受限 worker；无网络/只读字体 registry/CPU·内存·时间配额/崩溃重启与 no half-write；不得阻塞 MS 事件循环或浏览器主线程 | 攻击面/可用性 |
| T-18 | 解析攻击面：不可信字体先清洗/限长/拒非法表；禁用 SVG/位图/彩色/可变字体等未批准特性；不做 hinting 字节码执行；fuzz/CVE/依赖钉扎/SBOM | 安全 |
| T-19 | 审计：记录 provider artifact digest、registry digest、字体哈希、布局/缓存 key 哈希、结果哈希、actor/doc/op、结果码与耗时；文本内容默认只哈希 | 可追溯/隐私 |
| T-20 | 性能：冷/热缓存、250 字符、CJK、并发、p50/p95、内存/取消均需测量；数值未批前不宣称；不得阻塞事件循环 | 可运维 |
| T-21 | 回滚：provider flag off 时新 Text 写阻断、既有 Text 保持持久化但求值/输出 gated；不删数据、不静默换字体；缓存仅在版本/完整性匹配时显示并标记为派生，否则诊断占位 | 数据安全/诚实 |
| T-22 | 契约：若新增 shared 字段/RPC/schema，先 ADR/CCB + 版本 bump + 双端同发布；本 ADR 不引入依赖/不改产品代码 | P0-04/P0-07 |

---

## 4. 候选解析/整形栈（候选、许可证待 Legal、未选型）

> 本节只列技术候选，**不是选型**。表中“上游声明许可证”仅用于 Legal 分诊，
> **未核实、不是法律结论**；任何组件在 Legal 书面意见与 SBOM/安全门完成前
> 均为 `blocked-license`。候选版本/构建形态/传递依赖均未冻结。

| ID | 候选 | 角色 | 可能运行形态 | 优点（候选） | 风险/未知（候选） | 上游声明许可证（待 Legal 核实） | 状态 |
|---|---|---|---|---|---|---|---|
| LIB-01 | FreeType | OpenType 解析/轮廓提取（可含栅格化） | C，服务端 native 或 WASM | 成熟、字体格式覆盖广、轮廓 API 直接 | 内存安全历史/CVE、无整形、native/WASM 构建与许可 | FreeType License（FTL）或 GPLv2 双许可（上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-02 | HarfBuzz | 整形/布局（GSUB/GPOS、复杂脚本） | C++，服务端 native 或 WASM | 行业常用整形、CJK/复杂脚本覆盖好 | 需轮廓/字体后端配合、依赖体积、CVE/构建 | MIT 类（HarfBuzz “Old MIT”，上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-03 | Skia | 解析+整形+轮廓（SkFontMgr/SkShaper/SkParagraph） | C++，服务端/客户端 | 一体化、文本布局能力完整 | 体积/构建复杂、版本耦合、许可/专利/notice 面 | BSD-3-Clause（上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-04 | opentype.js | JS 解析/轮廓 | Node/浏览器 JS | 部署简单、纯 JS | 整形/复杂布局覆盖有限、性能/大字体/安全 | MIT（上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-05 | fontkit | JS 解析/布局 | Node/浏览器 JS | API 友好、布局支持候选 | 整形覆盖/确定性/大字体性能待证 | MIT（上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-06 | rustybuzz | Rust 整形（HarfBuzz 移植） | Rust native/WASM | 内存安全语言、WASM 友好 | 覆盖/行为需与 HarfBuzz/Onshape 对拍 | MIT（上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-07 | ttf-parser | Rust 解析/轮廓（配 rustybuzz） | Rust native/WASM | 内存安全、轻量 | 整形需另配、特性覆盖待证 | MIT 或 Apache-2.0（上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-08 | OpenType Sanitizer (OTS) | 解析前清洗/结构校验 | C++，服务端/构建期 | 浏览器同源清洗思路、降低恶意字体面 | 许可/维护/集成、非几何权威 | BSD-3-Clause（上游声明，未核实） | 候选；许可证待 Legal；未选型 |
| LIB-09 | fontTools / hb-subset | 构建期子集化/字体检查（非运行时权威） | Python/CLI 构建工具 | 子集化/CJK 体积控制 | 子集化=派生字体，许可/notice/provenance 另评 | MIT（fontTools）/ HarfBuzz 许可（上游声明，未核实） | 候选；许可证待 Legal；未选型 |

**组合候选（仍非选型）**：

| 组合 | 说明 | 状态 |
|---|---|---|
| FreeType + HarfBuzz | 轮廓 + 整形分工明确；需 native/WASM 构建 | 候选；待 Legal/安全/性能 |
| Skia 单栈 | 解析/整形/布局一体；体积/构建代价高 | 候选；待 Legal/安全/性能 |
| rustybuzz + ttf-parser | Rust/WASM 友好；与 HarfBuzz/Onshape 对拍要求高 | 候选；待 Legal/安全/性能 |
| 纯 JS（opentype.js/fontkit） | 部署简单；复杂整形/大字体风险 | 候选；待 Legal/安全/性能 |

**明确不采用为权威**：

| 方案 | 结论 | 理由 |
|---|---|---|
| Browser Canvas `fillText`/`Path2D` text-to-path | **不作权威** | 非确定性、服务端不可重放、冷开/导出不一致 |
| 第三方 SaaS 字形 API | **不作权威** | 网络依赖、隐私、许可、可用性、供应链 |
| 自研 OpenType 解析器 | 暂不（非 Phase 1 提议） | 成本/正确性/安全/fuzz 负担 |
| 位图/彩色字体作为几何 | **拒绝** | 非轮廓事实、与 Region/求解不一致 |

---

## 5. 字体资产来源与 CJK

### 5.1 来源与分发边界

| 来源 | 权威性 | 分发边界 | 许可/安全要求 | 状态 |
|---|---|---|---|---|
| 内置受控 font registry（服务器/构建产物） | **唯一权威（提议）** | 是否随客户端/WASM 分发取决于资产许可；服务端内部使用也可能涉及许可（待 Legal） | 可再分发/嵌入/子集化条款；哈希/provenance/SBOM；安全扫描 | 未选定；blocked-license |
| 系统字体（OS 安装） | **不作权威** | 不由平台分发，但随环境变化 | 平台无分发权；版本/字形不可复现；不得静默用于权威轮廓 | 不采用为权威 |
| 用户导入字体 | 仅该用户/文档（若未来批准） | 上传/存储/可能分发/导出 | EULA 归属、病毒/恶意字体扫描、ACL、配额、删除/导出限制 | Phase 1 默认关闭；未批准 |
| 客户端 Web font 下载 | 若内置则可能构成分发（待 Legal 判断） | 浏览器缓存/可能被提取 | 再分发/notice/子集化/WASM 许可 | 未选定；blocked-license |
| 构建期子集化字体 | 派生资产 | 随产物分发 | 派生/修改条款、保留名称/notice、哈希/provenance | 未选定；blocked-license |

> 候选内置资产包括上游声明为 **OFL/Apache 系列**的字体（FONT-02..FONT-06）；
> 许可证族标签不是结论，**待 Legal 核实**；OFL/Apache 也不等于可嵌入/可再分发/
> 可修改，具体义务以 Legal 书面意见为准。

### 5.2 候选字体资产（全部待 Legal、未选定、未内置）

> W0-A SK-C20 仅观察到 Onshape 字体下拉“很多字体”、默认 Open Sans、部分
> Bold/Italic 可用；**精确字体列表/数量未采集**。以下仅为候选资产，不能据此
> 推断 Onshape 字体集或任何许可结论。完整登记见
> `PHASE-1-FONT-AND-GLYPH-LICENSE-REGISTER-2026-12-08.md`。

| ID | 候选资产 | 用途候选 | 上游声明许可证（待 Legal 核实） | 状态 |
|---|---|---|---|---|
| FONT-01 | Open Sans | Latin UI 默认候选（Onshape live 线索） | Apache-2.0（上游声明，未核实） | 候选；待 Legal；未选定 |
| FONT-02 | Noto Sans | Latin/Greek/Cyrillic 覆盖候选 | OFL-1.1（上游声明，未核实） | 候选；待 Legal；未选定 |
| FONT-03 | Noto Sans CJK SC / Source Han Sans SC | CJK 覆盖候选 | OFL-1.1（上游声明，未核实） | 候选；待 Legal；未选定 |
| FONT-04 | Source Sans 3 | Latin 候选 | OFL-1.1（上游声明，未核实） | 候选；待 Legal；未选定 |
| FONT-05 | Roboto | Latin 候选 | Apache-2.0（上游声明，未核实） | 候选；待 Legal；未选定 |
| FONT-06 | IBM Plex Sans | Latin 候选 | OFL-1.1（上游声明，未核实） | 候选；待 Legal；未选定 |
| FONT-07 | DejaVu Sans | 覆盖/回退候选（复杂许可示例） | Bitstream Vera License + 公有领域组件（上游声明，未核实） | 候选；待 Legal；未选定 |

### 5.3 CJK 与复杂脚本

- **覆盖**：CJK 字形数量/文件体积大，需决定内置全集 vs 子集化；子集化是派生
  字体，许可/notice/provenance 必须重新登记。
- **整形**：CJK 通常无需复杂连字，但标点挤压/竖排/变体/地区字形可能影响布局；
  竖排/地区变体是否 Phase 1 以 SK-C20/live 为准，本 ADR 不假定。
- **回退链**：必须显式、确定、可审计；缺失字形时不得静默换到系统字体或其他
  未登记字体；回退若启用，回退字体也必须在 registry/许可登记内。
- **Emoji/彩色/位图字体**：Phase 1 默认拒绝/不支持，除非另有 live 证据与 ADR。
- **性能**：CJK 大字体冷解析/缓存/内存需单独测量；不得用未测量数字宣称达标。

---

## 6. 布局、轮廓与字形 token 契约

### 6.1 输入（事实）

- persisted `SketchDefinitionV2` text 参数：text 字符串、fontId/字体内容哈希、
  fontSize、placement、样式（bold/italic）、翻转、文本框/对齐等（字段以
  schema 为准）；
- 布局配置：行距/对齐/换行/字距/连字/flatten 容差/provider 配置版本；
- 表达式：provider **只消费已解析字符串**；表达式求值属上游表达式引擎/
  SK-C20，不在 provider 内实现，也不假定 `=1+1`/`=#foo` 语义。

### 6.2 输出（派生）

- glyph runs：字体 face、glyph id、码点簇、位置/advance、样式；
- contours：闭合/开放、点序列（quadratic/cubic 或已 flatten）、方向、孔洞层级；
- 稳定 token：`glyphRunId`/`glyphKey`/`contourToken`/`edgeToken`；
- 诊断：缺失字形/非法轮廓/限额/失败阶段。

### 6.3 稳定 token 提议

```ts
interface TextGlyphTokenInput {
  readonly providerId: string;
  readonly providerVersion: string;
  readonly registryDigest: string;
  readonly fontContentHash: string; // SHA-256
  readonly faceIndex: number;
  readonly textCodePoints: readonly number[]; // 规范化后的精确码点
  readonly fontSize: number;
  readonly style: { readonly bold: boolean; readonly italic: boolean };
  readonly layoutConfigHash: string;
  readonly flattenTolerance: number;
}
```

- token 只能由上述版本化输入 + 规范化轮廓几何派生；不得依赖内存地址、对象
  遍历顺序、时间、随机数、进程/机器路径。
- provider/registry/字体内容/布局配置变化 → token 失效；下游绑定必须显式
  失效/重绑，不得静默复用。
- 是否持久化 token 为下游引用由 S1/S4-OUTPUT ADR 决定；本 ADR 只要求可复现。

### 6.4 轮廓与 profile

- quadratic/cubic 轮廓按字体 unitsPerEm 与 fontSize 换算；Y 轴/翻转/对齐/
  文本框裁剪规则按 SK-C20 live。
- fill rule（nonzero/even-odd）、孔洞/嵌套、方向按字体与 Onshape live；不得
  用简单面积正负猜测。
- `classifyTextGlyphContours` 仍是 profile 校验入口；闭合/≥3 点/非自交/非零
  面积/稳定 edge token。
- 开放/自交/退化轮廓：整段文本失败（不生成部分 profile），诊断定位 glyph/
  contour；不得丢弃坏字形后假成功。
- 文本实体本身是否 profileEligible/可否被约束/尺寸驱动，按 S4-OUTPUT 与
  SK-C20；未证前不得假定。

---

## 7. 缓存与确定性

### 7.1 缓存

- 内容寻址：key 至少包含 T-13 所列字段；缓存值只含派生轮廓/token/诊断，
  不含用户私有内容明文。
- 不可变：key 相同值相同；版本变化旧 key 不再消费。
- 冷开：缓存可丢弃，必须能从 persisted 参数 + registry 重建。
- 完整性：缓存条目带内容哈希；损坏/不匹配 → 丢弃重建或 `sketch/text-cache-corrupt`。
- 隔离：不同文档/租户/ACL 不因全局缓存泄露文本内容；缓存键/日志不泄露
  原文；是否需要按文档分区由实现 ADR 定。
- 容量/淘汰：条目数/字节/内存上限 Pending Owner；淘汰不得改变正确性。

### 7.2 确定性

- 同 provider artifact、registry、字体内容、文本、字号/样式/布局/flatten
  配置 → 同输出（bit-identical 或声明的容差内等价）。
- 跨平台只承诺容差内等价；容差/数值策略须记录。
- 不允许依赖系统字体、locale 默认、时间戳、随机数、哈希表迭代顺序。
- 冷开/重算/导出/worker 重启均需一致；conformance 向量覆盖。

---

## 8. 失败码、字符/大小上限与配额

### 8.1 失败码（草案，未冻结）

| 代码（草案） | 触发 | 行为 | 重试 | 审计 |
|---|---|---|---|---|
| `sketch/text-provider-unavailable` | provider 缺失/flag off/握手失败/版本不匹配 | fail-closed；新写阻断；既有文本求值/输出 gated；不静默换字体 | 恢复后可重试 | 记录 provider/registry 状态 |
| `sketch/text-font-missing` | fontId 不在 registry | 整段文本失败；不 fallback；不截断 | 安装字体后可重试 | 记录 fontId |
| `sketch/text-font-unauthorized` | 字体存在但许可/ACL/租户未授权 | fail-closed；不渲染权威轮廓 | 授权后可重试 | 记录 fontId/授权主体 |
| `sketch/text-glyph-missing` | cmap 无码点/字形 | 整段失败；定位首个缺失码点/glyph；无部分 profile | 换字体/文本后可重试 | 记录码点/字体哈希 |
| `sketch/text-glyph-invalid` | 开放/自交/退化/零面积/方向非法 | 不产生 profile；不假成功 | 修正字体/文本后可重试 | 记录 glyph/contour |
| `sketch/text-too-long` | 超 250（计数单位待 SK-C20） | 拒绝；不截断 | 缩短后可重试 | 记录计数 |
| `sketch/text-char-invalid` | NUL/控制字符/非法代理对/不支持格式字符 | 拒绝；不静默替换 | 修正文本后可重试 | 记录码点 |
| `sketch/text-shaping-failed` | 整形无法形成 run/布局失败 | fail-closed；无部分轮廓 | 视原因 | 记录 stage |
| `sketch/text-limit-exceeded` | 字形/轮廓/点/字节/时间/内存/并发超限 | 拒绝；无部分结果；可取消 | 降低输入/配额后可重试 | 记录限额/实际值 |
| `sketch/text-provider-failed` | 解析/超时/worker 崩溃 | fail-closed；不消费旧帧/部分结果 | 瞬态可重试 | 记录 artifact/阶段 |
| `sketch/text-asset-rejected` | 清洗失败/非法表/超大/禁用特性 | 安全拒绝；不解析 | 否（除非资产修复） | 记录资产哈希/原因 |
| `sketch/text-cache-corrupt` | 缓存哈希/版本不匹配 | 丢弃重建；重建失败转 provider-failed | 是 | 记录 key 哈希 |
| `sketch/text-unsupported-feature` | 竖排/彩色/位图/可变字体等未批准特性 | 显式不支持；不近似 | 否 | 记录特性 |

> 最终代码/文案/schema 以实现 ADR/CCB 与 SK-C20 live 为准；本表不冻结。
> 所有失败均零设计写、无部分 profile、无静默 fallback；诊断不得含原始文本/
> 字体内容/私有路径。

### 8.2 字符与大小上限（草案）

| 项 | 当前/提议 | 状态 |
|---|---|---|
| 文本字符上限 | 250（shared 现状）；按 UTF-16 code unit / code point / grapheme 计数待 SK-C20 | 现状存在；单位 Pending |
| 表达式显示上限 | 70（UI 规则） | Pending live |
| 单文本字形数 | 提议 2048 | 草案；Pending Owner/性能 |
| 单文本轮廓数 | 提议 16384 | 草案；Pending |
| 单轮廓点数 | 提议 8192 | 草案；Pending |
| 单文本总点数 | 提议 524288 | 草案；Pending |
| 字体文件大小 | 提议 32 MiB | 草案；Pending |
| 单文档字体数 | 提议 32 | 草案；Pending |
| 解析/整形超时 | 提议单请求 ≤2s/≤1s（分阶段） | 草案；Pending 性能 |
| worker 内存 | 提议 512 MiB | 草案；Pending |
| 缓存条目/字节 | 未定 | Pending |
| 并发/队列 | 未定（单 in-flight 或小池） | Pending |

> 数值均为草案，不是已批准配额；实现前须 Owner/性能/安全批准并测试边界
> （250/251、字形数、超时、内存、取消）。超限拒绝，不截断、不丢字形后假成功。

---

## 9. Worker 隔离、解析攻击面与安全

### 9.1 Worker 隔离

- 解析/整形在**专用受限 worker**（独立进程/受限子进程；具体形态实现 ADR 定），
  不得在 MS 事件循环或浏览器主线程解析不可信字体。
- 无网络；只读字体 registry；除有界临时缓冲外不写文件系统；不得执行字体内
  脚本/任意代码；不得从字体元数据取路径/URL 访问资源。
- 有界队列/单 in-flight 或小池；CPU/内存/时间配额；queued cancel；
  崩溃 kill/restart/backoff；失败 no half-write。
- 启动握手：providerId/version/artifact digest/registry digest/schema version；
  不匹配 fail-closed。
- web 预览：调用服务端 provider，或使用**同版本**受控 WASM（同一 artifact/
  同一输出）；不得在浏览器另写解析器；主线程不得解析。

### 9.2 解析攻击面

| 风险 | 缓解（草案） |
|---|---|
| malformed/恶意表、整数溢出、越界 | 先清洗/结构校验（OTS 候选）；限长/限表数；fuzz |
| 超大字体/表/压缩膨胀 | 文件/表/解压/内存上限；超限拒绝 |
| GSUB/GPOS 递归/组合爆炸 | 迭代/深度/时间/字形数上限；超限拒绝 |
| TrueType hinting 字节码 | 权威轮廓不做 hinting 执行；禁用解释器 |
| SVG/位图/彩色字体 | Phase 1 默认拒绝；除非 live/ADR 批准 |
| 可变字体/未钉扎实例 | 默认拒绝或钉扎命名实例；不得由用户任意轴驱动 |
| 字体元数据路径/URL 注入 | 不解析为路径/URL；只作受限显示文本/审计 |
| 供应链/CVE | 依赖钉扎/哈希/SBOM/CVE 监控；升级需回归 |
| 资源耗尽/DoS | 配额/队列/超时/取消/隔离；不得拖垮 MS |
| 字体许可/来源伪造 | registry 内容哈希/签名/provenance；拒绝未登记字体 |

- 安全评审、fuzz 语料与 CVE 响应必须在实现/发布前完成；本 ADR 不宣称已有
  安全证据。
- 字体上传（若未来用户导入）还需病毒/恶意字体扫描、配额、ACL、删除/导出
  限制与独立 ADR。

---

## 10. 审计、性能与回滚

### 10.1 审计

- 记录：provider artifact digest、registry digest、字体内容哈希、布局/缓存
  key 哈希、结果哈希、actor/doc/op、阶段/结果码/耗时/限额、是否命中缓存。
- 原始文本默认只哈希；调试日志不得含用户文本/字体内容/私有路径；如需临时
  诊断须显式、脱敏、限期。
- 失败/安全拒绝也审计；审计不因失败丢失。
- 公共仓只放脱敏结论/指针；字体/许可/私钥/私有证据不进公共仓。

### 10.2 性能

- 测量：冷解析 vs 热缓存；250 字符；CJK；多字体/多文档并发；worker 队列/
  取消；p50/p95/内存/CPU；缓存命中率/淘汰。
- 数值目标 Pending Owner/性能；未测量前不得宣称“达标/可扩展”。
- 不得阻塞 MS 事件循环；超时/取消必须零半写。
- 大字体/CJK 需单独预算；必要时子集化，但子集化资产需重新登记许可/provenance。

### 10.3 回滚

| 场景 | 行为 |
|---|---|
| provider flag off / 握手失败 | 新 Text 写阻断；既有 Text 参数保留；求值/输出 gated；诊断 `sketch/text-provider-unavailable`；不静默换字体 |
| provider 版本回退 | 仅回退到曾经 conformance 通过的 artifact；缓存/token 失效；下游绑定显式重绑；不混合版本 |
| 字体 registry 变更 | 旧字体仍可按内容哈希读取（若保留）；新文档用新 registry；token 失效/重绑；不静默替换 |
| 字体/库许可被撤回 | 停止分发/使用；替换资产/provider；重跑 conformance；旧文档 gated/只读；不删数据 |
| 缓存损坏/冷开 | 丢弃重建；失败则 provider-failed；不得显示旧字体/旧轮廓冒充当前 |
| 发布回滚 | artifact/registry/SBOM 同批回退；不消费旧 conformance/缓存；Gate/Release 门不变 |

- 数据迁移回滚：Text 参数是事实；无 schema downgrade；派生缓存可丢弃；
  回滚不删除用户文本。
- 现有 Text 文档在 provider 不可用时：不得用默认字体替代渲染成“成功”；可显示
  明确诊断占位/最后有效且版本匹配的派生缓存（标记为派生），否则不显示权威
  几何。

---

## 11. 集成点与跨仓影响

| 层 | 职责 | 约束 |
|---|---|---|
| shared | text kind/250/表达式显示/轮廓校验接口 | 不引入运行时解析器；新增字段需 ADR/CCB/版本 bump |
| modeling-server | 字体 registry/解析/整形/布局/glyph provider/缓存/worker | 单一权威；无网络；事务外解析；版本/摘要可审计 |
| web | Text 对话框/字体选择/预览/错误/禁用态 | 预览通过 provider；不本地生成权威轮廓；不硬编码字体能力 |
| viewer | 文本轮廓显示/选择/Region 投影 | 只显示；不持有事实；不解析字体 |
| 私有资产/发布 | 字体文件/许可记录/SBOM/provenance/证据 | 不进公共仓；按 ADR-G0-19 |
| editor/itwinjs-core/imodel-native | 预期不改 | 若需 native 解析器/ABI，另立 native ADR 并按 P0-08 |

- 配对：shared（若变）→ backend → web；RPC/接口冻结矩阵同 PR；未配对不得
  更新冻结清单。
- 兼容：旧客户端无 provider 时 Text 仍 gated/fail-closed；新写入要求新 backend；
  不批量改写旧文档。
- 许可/SBOM：字体/库/WASM/native 均入 SBOM/许可清单；无 SBOM/许可结论不得
  分发；未知许可证阻断（ADR-G0-19）。
- 不申请新 P0 例外；如确需，按 `EXCEPTIONS.md` 登记 owner/失效/退出计划。

---

## 12. SK-C20 证据缺口映射

W0-A `SK-C20` 当前 `reviewed`（Owner 2026-12-08 确认，**无第二人复核**）、
**不是 accepted**；`acceptanceStatus` 仍 `not-started`；未 accepted 不得标 `F`。
本 ADR 的 provider 设计不能替代 live 证据：

| 缺口 | 当前证据 | 对 provider 的影响 | 需要的 live 采集 | 状态 |
|---|---|---|---|---|
| 精确字体列表/数量 | 仅“很多字体”，默认 Open Sans；未记录完整列表/版本 | 默认字体/registry/字体选择 UI 不能冻结；不能声称 1:1 | 字体下拉全量名称/样式/版本（可截图/导出） | 未采集；gate |
| 表达式求值 | `=1+1`/`=#foo` 均被接受；`=#foo` 呈字面轮廓；语义未定 | provider 只消费已解析字符串；不得在 provider 内实现求值；上游表达式契约未定 | 有/无变量、`=1+1` 是否字面、错误/空值；与尺寸/表达式引擎联动 | 未定论；gate |
| 失败行为 | 超 250、缺字体、非法字符、阵列/镜像限制未采集 | 失败码/上限/回滚/UI 文案不能 freeze；不得猜 | 超限/缺字体/坏字形/非法字符/镜像/阵列的错误/undo/回滚 | 未采集；gate |
| 250 vs 70 | 计数 250；表达式显示 70（UI 规则）；单位未定 | 字符计数单位/存储/显示/错误边界未定 | 250/251、CJK/emoji/组合字符/代理对；70 显示规则 | 未定；gate |
| 粗体/斜体 | 部分字体 Bold/Italic 可创建；真实 face vs 合成未证 | 不得默认合成粗斜；face 选择/失败未定 | 真实 face/合成、缺 face 行为、几何差异 | 未采集；gate |
| 双向翻转 | 图标存在；几何语义未采集 | 翻转/镜像变换/token/Region 未定 | 翻转前后轮廓/约束/导出 | 未采集；gate |
| 字体 “Test” 歧义 | 人工报告字体名/文本内容均为 Test，无法区分 | 字体元数据/UI 语义不可推断 | 用不同字体名与文本复采 | 未定；gate |
| CJK/Unicode | 未采集 | 资产/整形/回退/体积未定 | CJK 文本、缺字形、竖排/变体（如可得） | 未采集；gate |
| 文本框/布局 | 仅“绘制界限框”；换行/对齐/行距未采集 | 布局/token/Region 未定 | 文本框拖拽/换行/对齐/行距/裁剪 | 未采集；gate |

> 任何 provider 实现/启用前：本 ADR 批准 + Legal 书面意见 + 安全/性能/conformance
> + SK-C20 accepted 或 Owner 批准的 blocked-evidence；否则保持 gated/未实现。
> 不得用“FreeCAD/其他 CAD”替代 Onshape live。

---

## 13. 测试/验收（草案）

- **单元/schema**：text 参数严格校验；250/表达式显示；未知字体/字符 fail-closed；
  旧 v1 只读。
- **解析/整形 conformance**：已知字体 fixture 的 cmap format 4/12、复合字形、
  quadratic/cubic、GSUB 连字、GPOS 字距、CJK；缺字形/坏轮廓/非法表。
- **确定性**：同输入冷/热/worker 重启/导出轮廓哈希一致；跨平台容差内等价；
  缓存 key/失效正确。
- **失败注入**：上表每个失败码；零写/无部分 profile/无静默 fallback；诊断定位；
  undo/回滚/冷开。
- **安全**：malformed/超大/递归/zip-bomb 类/路径注入/hinting/彩色/SVG/可变字体；
  清洗/fuzz/CVE 记录；worker 崩溃/超时/取消 no half-write。
- **上限**：250/251、字形/轮廓/点数/字体大小/字体数/时间/内存/并发边界；
  超限拒绝不截断。
- **缓存**：命中/失效/损坏/跨版本/冷开；不泄露文本。
- **UI**：字体选择/预览/错误/禁用/回滚；不得静默换字体或显示假成功。
- **1:1**：SK-C20 live 字体/粗斜/翻转/框/表达式/失败/undo 对照；未 accepted
  不得标 `F`。
- **性能**：冷/热、250、CJK、并发、p50/p95、内存/取消；数值批准后验收。
- **许可/SBOM**：字体/库/WASM/native 入 SBOM；license/notice/provenance；
  Legal 签字；未知/禁用许可阻断。
- **回滚**：provider off/版本回退/registry 变更/缓存丢弃/既有文档 gated；
  不删数据、不静默换字体。

---

## 14. 开放问题

1. 解析/整形栈选型（FreeType/HarfBuzz/Skia/opentype.js/fontkit/rustybuzz 等）
   与 Legal/安全/性能评审；native vs WASM。
2. 默认字体/字体集/版本/CJK 资产/子集化；Onshape 精确字体列表（SK-C20）。
3. 用户字体导入是否 Phase 1；权限/扫描/存储/EULA/删除/导出。
4. 粗体/斜体：真实 face vs 合成；缺 face 失败语义；live 证据。
5. 文本布局/文本框/换行/对齐/行距/字距/连字/双向翻转 的准确规则。
6. 表达式：provider 与表达式引擎的边界；`=1+1`/`=#foo` 语义；70 显示。
7. 字符计数单位（UTF-16/code point/grapheme）与 250/70 规则。
8. provider 服务端 vs 同版本 WASM 预览的确定性/延迟/部署/许可。
9. 字形 token/下游绑定/Region/版本变更重绑；是否持久化 token。
10. 上限/配额/缓存容量/并发/性能数值；worker 拓扑。
11. 字体 registry 治理/签名/不可变/回滚；字体缺失时的产品行为。
12. 审计/隐私：文本哈希/保留/调试；跨租户缓存隔离。
13. 导出/嵌入（PDF/图纸/交换格式）许可与字体子集/轮廓；Legal。
14. 字体/解析器许可结论与 SBOM/notice/provenance；WASM/native 分发形态。
15. provider 失败时既有 Text 文档的显示/编辑/输出/undo 细节。
16. 是否需要新 P0 例外（当前不申请）。

---

## 15. 不宣称

- 不宣称本 ADR 已批准/已选型/已引入依赖/已实现 Text/provider。
- 不宣称任何解析器、整形器、清洗器、字体文件或分发形态已获许可/合规；
  所有许可结论须独立 Legal 书面意见；本 ADR 与登记表都不是法律意见。
- 不宣称 SK-C20 已采集/已接受；W0-A 仍 reviewed/not accepted，accepted=0。
- 不宣称字体列表/默认字体/CJK/表达式/失败行为已与 Onshape 1:1。
- 不宣称 provider 安全/fuzz/性能/SBOM 已完成。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。**
