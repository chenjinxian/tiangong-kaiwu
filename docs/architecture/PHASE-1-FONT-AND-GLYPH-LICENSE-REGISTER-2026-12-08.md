# PHASE 1 字体与字形许可登记（Draft / Pending Legal）

- 标题：Phase 1 Text 字形/字体 provider 的候选库、候选字体、资产来源、分发边界、
  SBOM/provenance、阻塞状态与决策门
- 日期：2026-12-08
- 状态：**Draft / Pending Legal、Architecture、Security、Release；不是法律意见、
  不是许可结论、不是批准、不是实现授权、不是证据、不改变 Gate。**
- 关联：`ADR-P1A-TEXT-GLYPH-PROVIDER-DRAFT-2026-12-08.md`（Text provider）、
  `AIRR-P1A-S4-ENTITIES-2026-12-08.md`（SK-C20）、
  `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`（D-R2）、
  `ADR-G0-19-supply-chain-sbom-license.md`（SBOM/许可/发布门）、
  `docs/parity/phase1-parity-matrix.json`（SK-C20）、
  `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`（SK-C20
  reviewed/not accepted）
- 影响面：字体/字形解析、整形、清洗、子集化、字体资产、客户端/服务端分发、
  SBOM、发布与回滚
- Owner：架构 owner（Pending）、Legal（Pending/待指定）、Security（Pending/
  待指定）、Release/SBOM（Pending/待指定）

> **本登记不给出最终法律结论。** 表中“上游声明许可证”仅用于分诊与证据清单，
> **未核实、不构成许可意见**；任何“可再分发/可嵌入/可修改/可商用”的判断必须
> 由 Legal 书面意见给出。Legal 书面意见缺失时，相关组件/字体一律
> `blocked-license`，不得内置、分发、打包、演示或用于客户数据。
>
> **Gate 不变**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release.**
>
> **当前状态**：未选型任何解析/整形库；未选定任何默认字体/CJK 字体；未内置/
> 分发任何字体；未引入依赖；Text provider 未实现；SK-C20 未 accepted。

---

## 1. 登记范围与使用规则

### 1.1 范围

1. 运行时解析/整形/清洗/轮廓库（候选）；
2. 构建期字体检查/子集化工具（候选）；
3. 字体资产（候选默认字体、CJK、回退字体）；
4. 资产来源与分发形态（服务端/客户端/WASM/用户导入）；
5. SBOM/provenance/notice/许可文本要求；
6. 阻塞状态、Owner、决策门、Legal 待核实问题。

非范围：最终选型、依赖引入、产品实现、最终法律意见、导出/嵌入合同条款。

### 1.2 状态标签

| 标签 | 含义 |
|---|---|
| `候选` | 仅技术/许可分诊候选；不是选型 |
| `待 Legal 核实` | 上游声明或公开信息，未经 Legal 核实；不是结论 |
| `未选型` | 未选定；不得据此引入依赖/资产 |
| `blocked-license` | Legal 书面意见/许可门未完成；禁止分发/内置/商用 |
| `blocked-security` | 安全/fuzz/供应链评审未完成 |
| `blocked-owner` | Owner/ARB/CCB 未批准 |
| `not-collected` | 证据/SK-C20 live 未采集 |
| `Pending` | 签字/批准/证据未完成 |

标签可叠加；**任何 `候选` 行默认同时为 `blocked-license + 未选型 + Pending`**。

### 1.3 登记字段

每个组件/资产至少记录：名称、版本、来源、用途、运行/分发形态、上游声明许可证
（待 Legal 核实）、SBOM 条目、provenance、阻塞状态、Owner、决策门、复核日期。

---

## 2. 候选解析/整形/清洗库（全部候选、待 Legal、未选型）

> **本节不选型。** 每一行均为：**候选 + 许可证待 Legal 核实 + 未选型**；状态列
> 另标安全/Owner/发布阻塞。许可证列是“上游声明”，未核实；不得据此判断 GPL/
> copyleft/patent/notice/链接方式/分发义务。候选版本、构建配方、传递依赖均未
> 冻结。

| ID | 候选 | 用途/角色 | 运行/分发边界（候选） | 上游声明许可证（**待 Legal 核实**） | SBOM/provenance 要点 | 阻塞状态 | Owner | 决策门 |
|---|---|---|---|---|---|---|---|---|
| LIB-01 | FreeType | OpenType 解析/轮廓提取（可含栅格化） | 服务端 native；或客户端 WASM；TBD | FreeType License（FTL）或 GPLv2 双许可（上游声明，**未核实**） | 版本/源码/commit/构建配方/artifact SHA-256/license 文本/notice/传递依赖/CVE 扫描；native 或 WASM digest | `blocked-license`、`blocked-security`、`未选型` | 架构（技术）+ Legal（许可） | DG-F1/F2/F3 |
| LIB-02 | HarfBuzz | 整形/布局（GSUB/GPOS、复杂脚本） | 服务端 native；或客户端 WASM；TBD | MIT 类（HarfBuzz “Old MIT”，上游声明，**未核实**） | 同上；整形配置/版本必须可追溯；WASM artifact digest | `blocked-license`、`blocked-security`、`未选型` | 架构 + Legal | DG-F1/F2/F3 |
| LIB-03 | Skia | 解析+整形+轮廓/布局一体（SkFontMgr/SkShaper/SkParagraph） | 服务端/客户端；体积/构建待评 | BSD-3-Clause（上游声明，**未核实**） | 同上；基础镜像/构建工具/传递依赖/notice；体积/许可证文本 | `blocked-license`、`blocked-security`、`未选型` | 架构 + Legal | DG-F1/F2/F3 |
| LIB-04 | opentype.js | JS 解析/轮廓 | Node/浏览器 JS；客户端/服务端 | MIT（上游声明，**未核实**） | 版本/来源/hash/传递依赖/license/notice；浏览器打包清单 | `blocked-license`、`blocked-security`、`未选型` | 架构 + Legal | DG-F1/F2/F3 |
| LIB-05 | fontkit | JS 解析/布局 | Node/浏览器 JS；客户端/服务端 | MIT（上游声明，**未核实**） | 同上；布局/整形覆盖需 conformance | `blocked-license`、`blocked-security`、`未选型` | 架构 + Legal | DG-F1/F2/F3 |
| LIB-06 | rustybuzz | Rust 整形（HarfBuzz 移植） | 服务端 native/WASM；客户端 WASM | MIT（上游声明，**未核实**） | 同上；Rust 工具链/依赖/CVE/WASM digest | `blocked-license`、`blocked-security`、`未选型` | 架构 + Legal | DG-F1/F2/F3 |
| LIB-07 | ttf-parser | Rust 解析/轮廓（配 rustybuzz） | 服务端 native/WASM；客户端 WASM | MIT 或 Apache-2.0（上游声明，**未核实**） | 同上；组合栈整体 SBOM/许可 | `blocked-license`、`blocked-security`、`未选型` | 架构 + Legal | DG-F1/F2/F3 |
| LIB-08 | OpenType Sanitizer (OTS) | 解析前清洗/结构校验 | 服务端/构建期 | BSD-3-Clause（上游声明，**未核实**） | 同上；清洗规则版本/测试语料/失败码 | `blocked-license`、`blocked-security`、`未选型` | 架构 + Security + Legal | DG-F1/F2/F3 |
| LIB-09 | fontTools / hb-subset | 构建期字体检查/子集化（非运行时权威） | 构建期/私有流水线 | MIT（fontTools）/ HarfBuzz 许可（上游声明，**未核实**） | 工具版本/配方/输入字体/输出派生字体哈希/notice/许可文本 | `blocked-license`、`未选型` | 架构 + Legal + Release | DG-F2/F4/F5 |

**组合候选（仍非选型）**：

| 组合 | 角色 | 主要未决 |
|---|---|---|
| FreeType + HarfBuzz | 轮廓 + 整形 | 构建/WASM 一致性、许可、CVE、性能 |
| Skia 单栈 | 解析+整形+布局 | 体积/构建/notice/性能/许可 |
| rustybuzz + ttf-parser | Rust/WASM | 与 HarfBuzz/Onshape 输出对拍、覆盖 |
| opentype.js / fontkit | 纯 JS | 复杂整形/CJK/大字体/安全 |

**明确不作为权威**（登记为拒绝项，避免误用）：

| 方案 | 状态 | 原因 |
|---|---|---|
| Browser Canvas `fillText`/`Path2D` text-to-path | **拒绝为权威** | 非确定性、服务端不可重放、冷开/导出不一致 |
| 第三方 SaaS 字形 API | **拒绝为权威** | 网络/隐私/许可/可用性/供应链 |
| 自研 OpenType 解析器（Phase 1） | 暂不 | 成本/正确性/安全/fuzz 负担 |
| 未登记字体/系统字体作为权威 | **拒绝** | 不可复现/无分发权/许可不明 |

---

## 3. 候选字体资产（全部候选、待 Legal、未选定）

> **本节不选定默认字体。** 每一行均为：**候选资产 + 许可证待 Legal 核实 +
> 未选定**；状态列另标阻塞。W0-A SK-C20 仅观察到 Onshape 字体下拉有“很多
> 字体”、默认 Open Sans、部分字体支持 Bold/Italic；精确字体列表/版本/数量未
> 采集。
> Onshape 的默认字体不是我们的许可来源；不得据此内置/分发。字体版本、文件大小、
> 子集化策略、Bold/Italic face 均未选定。

| ID | 候选资产 | 候选用途 | 分发边界（候选） | 上游声明许可证（**待 Legal 核实**） | 版本/来源/provenance | 阻塞状态 | Owner | 决策门 |
|---|---|---|---|---|---|---|---|---|
| FONT-01 | Open Sans | Latin UI 默认候选（Onshape live 线索） | 服务端 registry 和/或客户端字体文件；TBD | Apache-2.0（上游声明，**未核实**） | 字体版本/上游发布/获取记录/SHA-256/name table ID/OS-2 fsType（事实记录，法律含义待 Legal） | `blocked-license`、`未选定` | Legal + Product + Release | DG-F2/F4/F5 |
| FONT-02 | Noto Sans | Latin/Greek/Cyrillic 覆盖候选 | 服务端/客户端；TBD | OFL-1.1（上游声明，**未核实**） | 同上；子集化/派生状态需登记 | `blocked-license`、`未选定` | Legal + Product | DG-F2/F4/F5 |
| FONT-03 | Noto Sans CJK SC / Source Han Sans SC | CJK 覆盖候选 | 服务端/客户端；体积/子集化 TBD | OFL-1.1（上游声明，**未核实**） | 同上；CJK 大字体/子集化/派生/notice | `blocked-license`、`未选定` | Legal + Product + Release | DG-F2/F4/F5 |
| FONT-04 | Source Sans 3 | Latin 候选 | 服务端/客户端；TBD | OFL-1.1（上游声明，**未核实**） | 同上 | `blocked-license`、`未选定` | Legal + Product | DG-F2/F4/F5 |
| FONT-05 | Roboto | Latin 候选 | 服务端/客户端；TBD | Apache-2.0（上游声明，**未核实**） | 同上 | `blocked-license`、`未选定` | Legal + Product | DG-F2/F4/F5 |
| FONT-06 | IBM Plex Sans | Latin 候选 | 服务端/客户端；TBD | OFL-1.1（上游声明，**未核实**） | 同上 | `blocked-license`、`未选定` | Legal + Product | DG-F2/F4/F5 |
| FONT-07 | DejaVu Sans | 覆盖/回退候选（复杂许可示例） | 服务端/客户端；TBD | Bitstream Vera License + 公有领域组件（上游声明，**未核实**） | 同上；组件级许可/notice 需拆分 | `blocked-license`、`未选定` | Legal + Product | DG-F2/F4/F5 |

> 字体资产必须记录：字体家族/样式/版本、上游发布/commit 或 release、获取日期/
> 来源、文件 SHA-256、face index、name table ID、OS/2 `fsType`（仅记录事实，
> **Legal 未核实前不解释为嵌入许可**）、是否子集化/派生、许可文本、notice、
> 分发形态。未知/缺失字段 → `blocked-license`。

---

## 4. 资产来源与分发边界（客户端/服务端）

| ID | 来源/形态 | 用途 | 分发边界 | 许可/notice 风险 | 安全/运维要求 | 状态 |
|---|---|---|---|---|---|---|
| SRC-01 | 服务端字体 registry（不随客户端分发） | 权威 glyph provider | 服务端内部使用；字体字节不发给客户端 | 可能涉及服务端使用/复制/缓存许可（待 Legal）；SaaS 条款待 Legal | 只读/内容哈希/签名/审计/无网络 | `blocked-license`、未选定 |
| SRC-02 | 客户端内置字体文件（Web 下载） | 客户端预览/显示 | **可能构成对客户端分发（待 Legal 判断）** | 再分发/嵌入/notice/子集化/字体名称条款 | CSP/缓存/完整性/可提取性 | `blocked-license`、未选定 |
| SRC-03 | 客户端 WASM 解析器 | 低延迟预览 | 可能构成分发解析器二进制（待 Legal 判断） | 库许可/WASM 分发/notice/专利 | WASM 完整性/隔离/内存/无网络 | `blocked-license`、`blocked-security`、未选定 |
| SRC-04 | 系统字体（OS 安装） | 非权威预览 | 平台不分发 | 平台无分发权；环境差异/不可复现 | 不得静默顶替；不得用于权威轮廓 | 不采用为权威 |
| SRC-05 | 用户导入字体 | 用户/文档私有 | 上传/存储/可能导出/分发 | EULA 归属/再分发/嵌入/删除/侵权/takedown | 病毒/恶意字体扫描/ACL/配额/隔离/审计 | `blocked-owner`、`blocked-license`、`blocked-security`；Phase 1 默认关闭 |
| SRC-06 | 构建期子集化字体 | 体积控制/派生资产 | 随产物/客户端分发 | 派生/修改/保留名称/notice/许可文本 | 构建配方/输入输出哈希/provenance | `blocked-license`、未选定 |
| SRC-07 | 运行期 CDN/网络字体 | 动态加载 | 网络依赖 | 隐私/可用性/许可/供应链 | **拒绝**（provider 无网络） | 拒绝 |

**分发边界结论（仅流程，不是法律结论）**：

- 服务端使用仍可能涉及许可义务（待 Legal）；客户端下载字体/WASM 可能构成额外
  分发事件（待 Legal 判断）；两者都必须由 Legal 按实际交付形态给出书面意见。
- 未取得书面意见前：不得内置字体、不得下发字体字节、不得打包 WASM/native、
  不得对外演示字体选择器或 Text 轮廓。
- 系统字体不得作为服务端权威；用户导入不得默认开启。

---

## 5. SBOM / provenance / notice 要求

### 5.1 库/运行时组件

每个候选库（含传递依赖、WASM/native、构建工具、基础镜像）至少记录：

1. 名称/版本/来源（仓库 URL、commit/tag/release）；
2. 许可证标识（**待 Legal 核实**）与许可证文本/notice；
3. artifact SHA-256 / 签名 / 构建配方 / 编译选项；
4. 传递依赖清单与 CVE/许可证扫描结果；
5. 在 SBOM（SPDX 或 CycloneDX）中的条目与 release manifest 引用；
6. 分发形态（服务端/客户端/WASM/native）与对应义务；
7. 变更/升级记录与重新评审触发条件。

### 5.2 字体资产

每份字体文件至少记录：

1. 家族/样式/版本；上游发布/获取来源/日期；
2. 文件 SHA-256、文件大小、face index；
3. name table ID（家族/子家族/唯一 ID/版本/PostScript 名等）；
4. OS/2 `fsType`（**只记录事实；法律含义待 Legal**）；
5. 是否子集化/派生/修改；修改工具/配方；输出哈希；
6. 许可证文本/notice/ attribution 要求（待 Legal）；
7. 分发形态（服务端/客户端/嵌入导出）；
8. SBOM 条目与 release manifest 引用。

### 5.3 发布门（与 ADR-G0-19 一致）

- 无 SBOM / 未知许可证 / 禁止许可证未阻断 → **stop-ship**；
- 无许可文本/notice/provenance → **stop-ship**；
- 客户端/on-prem 产物包含未批准字体/库 → **stop-ship**；
- SBOM/manifest 只放脱敏摘要；字体文件/许可证据/私有路径不入公共仓；
- 发布须 Legal + Security + Release Owner 书面批准；例外按 `EXCEPTIONS.md`
  登记 owner/失效/退出计划。

---

## 6. 阻塞状态总表

| 项 | 当前状态 | 原因 | 解除条件 | Owner |
|---|---|---|---|---|
| 解析/整形库选型 | `blocked-license`、`未选型`、`Pending` | Legal/安全/性能/集成未完成 | DG-F1/F2/F3 + Owner/ARB | 架构 + Legal |
| 默认 Latin 字体 | `blocked-license`、`未选定` | 许可/分发/版本未定；SK-C20 字体列表未采集 | DG-F2/F4/F5 + SK-C20 | Legal + Product |
| CJK 字体/子集化 | `blocked-license`、`未选定` | CJK 许可/体积/子集化/派生未评 | DG-F2/F4/F5 | Legal + Product + Release |
| 客户端字体/WASM 分发 | `blocked-license`、`blocked-security` | 分发事件/许可/安全未评 | DG-F2/F3/F5 | Legal + Security + Release |
| 用户导入字体 | `blocked-owner`、`blocked-license`、`blocked-security` | Phase 1 默认关闭；EULA/扫描/ACL/存储未定 | 独立 ADR + Legal + Security + Owner | Product + Legal + Security |
| 服务端 font registry | `blocked-license`、未实现 | 资产/许可/签名/审计未定 | DG-F2/F5 + 实现 ADR | Architecture + Legal |
| Text glyph provider 实现 | `blocked-owner`、`blocked-license`、`blocked-security` | Text ADR 未批准；库/资产未选；安全/性能未证 | Text ADR 批准 + DG-F1..F5 | Architecture + Legal + Security |
| Text provider 发布 | `blocked-owner`、`blocked-license` | SBOM/notice/CCB/release 门未过 | DG-F6/F7 + CCB + Release | Release + Legal |
| SBOM/provenance（字体） | `Pending`、未实现 | 无资产清单/哈希/许可文本 | DG-F5 | Release/SBOM |
| SK-C20 live | `not-collected`、`reviewed`、**not accepted** | 精确字体列表/表达式/失败未闭 | W0-A 补采 + Owner accepted/批准 blocked-evidence | Product/Evidence owner |
| 公开仓字体/许可证据 | `Pending` | 只能放脱敏结论/指针 | DG-F5 + P0-07 审计 | Architecture + Release |

---

## 7. Owner 与签字（Pending）

| 角色 | 姓名/状态 | 职责 | 签字状态 |
|---|---|---|---|
| 架构 owner | chenjinxian（Pending） | Text provider 架构/ADR/能力门 | **Pending** |
| Legal owner | 待指定（Pending） | 许可书面意见/分发/嵌入/notice | **Pending** |
| Security owner | 待指定（Pending） | 解析攻击面/fuzz/供应链/隔离 | **Pending** |
| Release/SBOM owner | 待指定（Pending） | SBOM/provenance/发布门/回滚 | **Pending** |
| Product/字体选择 owner | 待指定（Pending） | 字体集/默认/CJK/用户导入 | **Pending** |

- 本登记不能自我批准；Legal 书面意见缺失即 `blocked-license`。
- 任何“已合规/已授权/可分发”表述必须有可引用的书面结论与适用范围；本表不提供。

---

## 8. 决策门

| Gate | 入口条件 | 退出证据 | Owner | 当前状态 |
|---|---|---|---|---|
| DG-F1 技术候选短名单 | 候选库/组合/字体可比较 | 评分矩阵（解析/整形/CJK/确定性/性能/部署/体积/维护） | 架构 + Security | Pending |
| DG-F2 Legal 书面意见 | 每个组件/字体/分发形态 | 许可文本/结论/适用范围/义务/notice；未知/禁止 → 阻断 | Legal | Pending |
| DG-F3 安全评审 | 锁定候选 | 威胁模型/清洗/fuzz/CVE/隔离/资源上限/签名 | Security | Pending |
| DG-F4 几何/确定性/性能 conformance | 可运行候选 | 轮廓/布局/字形 token/冷开/跨平台/性能向量通过 | 架构 + QA | Pending |
| DG-F5 SBOM/provenance/notice | 资产/构建清单 | SPDX/CycloneDX、哈希、许可文本、notice、release manifest | Release/SBOM + Legal | Pending |
| DG-F6 Owner/ARB/CCB | DG-F1..F5 通过 | 批准记录/实现授权/配对发布计划 | Owner/ARB/CCB | Pending |
| DG-F7 Release/回滚演练 | DG-F6 通过 | 签名/digest/SBOM/回滚/撤回演练 | Release + Security | Pending |

> Gate 不可跳过、不可自我批准、不可用“内部试用/供应商声明/即将替换”替代书面
> 结论或自动化门禁。

---

## 9. Legal 待核实问题清单（不是结论）

1. 服务端 SaaS 使用、复制、缓存字体是否构成分发/发行；适用条款。
2. 客户端下载字体文件、WASM 解析器、浏览器缓存是否构成分发；notice 义务。
3. 字体嵌入 CAD 文档/图纸/导出（PDF/图片/交换格式）的许可与限制。
4. 轮廓提取/字形几何是否构成字体衍生作品/修改；子集化/转换的许可影响。
5. 子集化/修改后的名称保留、版本、notice、许可文本传播要求。
6. attribution/notice 的放置位置与形式（UI/关于/发行说明/源 offer）。
7. UI 中显示字体名称/商标的许可/商标风险。
8. 用户导入字体的责任/归属/EULA 验证/侵权投诉/takedown/删除。
9. CJK 大字体（Noto CJK/Source Han）再分发/子集化/体积/notice。
10. 双许可组件（如 FreeType FTL/GPLv2）的选路与交付形态影响；GPL/AGPL 在
    客户端/on-prem/SaaS 的边界。
11. patent/trademark/出口/制裁清单（如适用）与字体/库的适用性。
12. 缓存/临时副本/备份/灾备是否构成额外复制/分发。
13. OS/2 `fsType` 等字体嵌入标志的法律含义与执行方式。
14. WASM/native 静态/动态链接、打包、容器分发、SBOM 的法律义务。
15. 字体/库许可变更/撤回时的停用、替换、召回与客户通知。
16. 公开仓/私有仓/发布记录中可以出现哪些字体/许可元数据与文本。

> 以上问题仅用于 Legal 评审清单；本登记**不回答**、不推断、不给出结论。

---

## 10. 与 SK-C20 / Text ADR 的对应

| 事项 | 登记状态 | 说明 |
|---|---|---|
| 精确字体列表/数量（SK-C20） | `not-collected` | 无法冻结默认字体/字体集；FONT-01..07 仅为候选 |
| 表达式求值（SK-C20） | 未定论 | 与许可无关；provider 只消费已解析字符串；不在本登记决策 |
| 失败行为（SK-C20） | `not-collected` | 不影响许可候选，但影响 Text ADR 验收；未 accepted 不得 F |
| 字体默认/粗斜/翻转（SK-C20） | reviewed/not accepted | 不得据此内置字体或声明 1:1 |
| 字体分发/嵌入/子集化 | `blocked-license` | 必须 DG-F2/DG-F5 |
| CJK 覆盖 | `blocked-license`、未选定 | FONT-03 候选；体积/子集化/许可待评 |
| 用户字体导入 | `blocked-owner`/`blocked-license`/`blocked-security` | Phase 1 默认关闭 |
| Text provider 实现 | `blocked-owner` 等 | Text ADR 未批准；本登记不授权 |

> SK-C20 仍 `reviewed`、`acceptanceStatus=not-started`、accepted=0；本登记不改变
> 该状态，也不替代 live 证据。

---

## 11. 复核与变更

- 本登记每季度或任一候选/版本/许可/分发形态变化时复核。
- 新增候选/字体/子集化产物必须新增行并完成 DG-F2/F5；不得“先内置后补”。
- 许可结论变化 → 立即停止相关分发/使用，按 ADR-G0-19 撤回/替换/通知。
- 公共仓只保留脱敏候选/结论/指针；许可文本/字体文件/私有证据放受控发布记录
  或私有库。
- 版本记录：v1 Draft（2026-12-08，初始候选登记）。

---

## 12. 不宣称

- 不宣称本登记是法律意见或任何许可结论；所有“上游声明许可证”均**待 Legal
  核实**。
- 不宣称任何库/字体已选型、已批准、已引入依赖、已内置、已分发、已可商用。
- 不宣称字体/库/WASM/native/SBOM/provenance 已合规或已实现。
- 不宣称 SK-C20 已采集/已接受；W0-A 仍 reviewed/not accepted，accepted=0。
- 不宣称 Text provider 已实现/已启用/已与 Onshape 1:1。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。**
