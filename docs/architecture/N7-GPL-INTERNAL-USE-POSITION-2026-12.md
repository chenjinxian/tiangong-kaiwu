# N7 / GPL 内部使用与局域网交付立场（2026-12，Proposed）

> 状态：**Proposed；Owner D27（2026-12-02）已批准“按内部使用/分发事实处理”的
> 推荐方向，但这不是 Legal 意见、不是合规结论、不是发布授权，也不构成 Stage 1
> 入口。当前含 GPL `slvs.node` 的 artifact 仍为 stop-ship（对外分发）。**
> 日期：2026-12-02
> 范围：D26/D27 的本地 + 局域网 Stage 1 范围；GPL-3.0-only 的 libslvs/SolveSpace
> `slvs.node`；N6 绳墨（ShengMo）仍为未来 backend（当前 SolveSpace）。
> 关联：`STAGE-0-DECISION-REGISTER-2026-12.md` D23/D26/D27、U9/U12；
> `STAGE-1A-ENTRY-DECISION-PACKET-2026-12.md` §4/§5；
> `STAGE-0B-REMAINING-ARB-DECISION-PACKET-2026-12.md` §7（S0B-ARB-07）；
> `ADR-G2-06-native-constraint-solver.md`；`ADR-G0-19-supply-chain-sbom-license.md`；
> `EXCEPTIONS.md`（X-08）。
> 证据边界：只使用公开/脱敏事实；不含私有源码/路径/密钥/native 构建证据/客户
> 数据。本文件不是法律意见；所有 distribution 判定均标注“需 Legal 决定”。

---

## 1. 当前事实（只读基线）

### 1.1 当前 artifact 与 GPL 状态

已公开的 N7 证据/文档记录：

- 当前公开取用的 modeling-server 产物包含 **`slvs.node`**（libslvs/SolveSpace，
  GPL-3.0-only；NAPI addon）；
- 产物内**没有** GPL COPYING/NOTICE/VENDOR、source offer、第三方 notices；
- 没有文件型 SBOM、签名（signature）或 attestation；provenance 缺
  sourceCommit/buildId/profile 绑定；
- N7 remediation **synthetic gate 17/17**，但**真实 artifact default/on-prem/
  SaaS 3/3 FAIL**（13 failed checks/profile）；
- Legal/Release L1–L8 未签；现有含 `slvs.node` 的 artifact（包括预览产物）处置
  仍未关闭。

这与 ADR-G0-19 的 stop-ship 口径一致：**公开/客户端/on-prem 产物含
`slvs.node` 且无合规方案时，不得对外分发**。

### 1.2 D26/D27 的范围

- **D26（2026-12-02）**：Stage 1 目标环境 = **本地 + 局域网**；Phase 1 单写者/
  多只读；不要求生产云/公网/registry 发布/K8s 集群/多架构/生产 OAuth/OIDC/
  远端 CI/签名 SBOM。生产项转未来发布里程碑，不作为 Stage 1 入口证据。
- **D26 同时明确**：N7/GPL 仍按内部使用/分发事实由**法务判定**；schema/BIS/
  config/cursor/N10 决策仍必须关闭；开发-only 例外不恢复。
- **D27（2026-12-02）**：批准“N7/GPL 按内部使用/分发事实处理”的推荐方向；
  授权 gate-only commit/push（不发布/tag）；不改变其他 Gate，Stage 1 仍需全部
  关闭。

### 1.3 N6 的边界

N6 绳墨（ShengMo）**未研发**（owner 2026-12-01 澄清），已转未来 backend
milestone；当前只能用 SolveSpace/Slvs，且仅纯云 SaaS 姿态。不得用“未来替换
绳墨”作为当前 GPL artifact 的合规依据。

---

## 2. 问题与术语

### 2.1 要回答的问题

在 D26/D27 的本地/LAN Stage 1 范围内：

1. 单法人内部使用（开发、测试、内部演示）是否构成 GPLv3 的 **convey**
   （工程上常称 distribution/交付）？
2. 局域网内把 artifact/镜像/安装包交付给另一法人、承包商、关联公司或客户，
   是否构成 convey？
3. 若 LAN 交付构成 convey，最低需要哪些 notice/source offer/provenance/
   SBOM/签名/attestation？
4. D26 对生产 registry/SBOM/signature/attestation 的后置，是否改变了 GPL 义务？
5. 当前 `slvs.node` artifact 在 Stage 1 本地/LAN 范围内能否使用？以什么条件？

### 2.2 术语（工程口径，最终以 Legal 解释为准）

- **GPLv3 “propagate”**：指需要版权许可才能进行的行为；
- **GPLv3 “convey”**：指任何使其他方能够制作或接收副本的 propagate 行为；
  仅通过网络与用户交互、**不转移副本**，本身不构成 convey；
- **internal use（内部使用）**：同一法人实体内部、不向其他方交付副本的使用；
  雇员/承包商的边界、关联公司、客户环境均需事实判断；
- **distribution/交付**：本文作为工程统称，指把 object code/镜像/安装包/
  artifact 提供给另一方的行为；不自行等同 GPLv3 的 convey；
- **Corresponding Source**：GPLv3 定义的对应源码，包含生成、安装和运行
  object code 所需的脚本/接口描述等；
- **LAN delivery**：通过局域网把 artifact/镜像/安装包/源码包交付给另一方，
  或让另一方在自有环境运行；与“用户仅远程访问服务、不获得副本”不同。

**本文件不是法律意见**：GPL 的 convey/aggregation/derivative work 判定高度依赖
交付事实、代码边界、合同与实体关系，必须由 Legal 书面决定。

---

## 3. 场景分析（Proposed；Legal 决定）

> 下表是工程假设，用于把事实问清楚，不是法律结论。任何“内部使用”主张都必须
> 有 Legal 认可的实体/人员/交付边界，并保留证据。

| # | 场景 | 是否转移副本/交付 | 工程假设（需 Legal） | 当前可用性 |
|---|---|---|---|---|
| S1 | 同一法人实体内部开发/测试；artifact 只在内部主机/内部 CI，不向外部提供 | 通常不向其他方交付副本 | 倾向 internal use；雇员/承包商边界仍需 Legal 确认 | 仅内部、无外部分发；保留 stop-ship 标记 |
| S2 | 同一法人实体的 LAN 内，员工远程使用内部服务；artifact 不离开实体控制 | 可能不构成向其他方 convey，但需看访问/复制能力 | 需 Legal 按“是否使其他方接收副本”判断 | 可作为内部 LAN 候选，不得对客户/合作伙伴开放 |
| S3 | LAN 内把 artifact/镜像/安装包交给承包商、关联公司、另一法人 | 是（对象代码副本交付） | 高度可能构成 convey/distribution | **未满足 GPL 合规包前不得交付** |
| S4 | 客户/合作伙伴在自己的 LAN/on-prem 安装、运行 | 是（交付 object code/产物） | 构成 distribution 的风险最高；on-prem 还受 P0-09/D23 限制 | **禁止**；需 Legal + 合规包 + on-prem 决策 |
| S5 | SaaS/远程服务；用户通过网络使用，不获得 object code 副本 | 通常不因网络交互本身构成 convey（GPL 非 AGPL） | 仍需 Legal 判断服务/输出/合同；不得套用 AGPL 结论 | 仅按当前 SaaS 姿态；不宣称合规 |
| S6 | 内部 artifact 仓库/CI 缓存；不向外部提供 | 通常为内部复制 | 倾向 internal use；需访问控制与审计 | 内部可用；不得作为对外 artifact 源 |
| S7 | 通过 LAN 提供 Docker 镜像/zip/npm 包/安装包下载 | 是（接收方可取得副本） | 可能构成 convey；镜像内含 GPL 组件时需合规包 | **未满足 notice/source offer 前不得开放** |
| S8 | 将 `slvs.node` 嵌入 proprietary 主程序并交付 | 是，且可能涉及 derivative/aggregation 争议 | Legal 必须判断链接/聚合/衍生边界 | **stop-ship**；不得由工程自行判定“聚合即安全” |

**关键结论（工程层面，不是法律结论）**：

- “内部使用”不是 GPL 的普遍豁免；GPL 义务主要由 **convey** 触发。单法人内部、
  不向其他方交付副本的场景风险最低，但实体边界/承包商/关联公司必须由 Legal
  认定；
- **任何把 artifact/镜像/安装包交给另一法人或客户的行为，在 Legal 判定前按
  潜在 distribution 处理，fail-closed**；
- LAN 本身不是判断标准；“是否使其他方能够制作或接收副本”才是核心事实；
- 网络服务访问（S5）不能直接套用 AGPL 的网络条款；GPLv3 下是否 convey 仍需
  Legal 判断。

---

## 4. 若 LAN 交付构成 distribution：最低要求

> 以下为 GPLv3 义务的工程化清单，不替代 Legal 对具体交付的结论。GPLv3 条文
> 序号仅作定位：§4（verbatim 副本）、§5（修改版源码）、§6（非源码形式）、
> §10（不得附加限制）。

### 4.1 Notice / license

- 随交付提供 GPLv3 许可证文本（COPYING）与版权/许可 notices；
- 保留所有 copyright/attribution notices；若修改过，标注修改与日期；
- 提供第三方 notices（至少覆盖 libslvs/SolveSpace 及其依赖）；
- 不得对接收方施加与 GPL 冲突的额外限制（§10）；
- 若交付镜像/容器，许可证文本与 notices 必须在镜像内可获取，不能只在仓库。

### 4.2 Source offer / Corresponding Source

- 以 GPLv3 §6 允许的方式提供 **Corresponding Source**：
  - 随 object code 一起提供；或
  - 书面 offer（有效期至少三年）提供源码；或
  - 通过等价网络位置提供（适用于从网络下载的 object code）；
- 源码必须包含生成、安装、运行 object code 所需的脚本/接口描述（例如构建
  脚本、安装信息；User Product 还涉及 Installation Information）；
- 源码包必须可复现/可校验（source commit、build id、profile、digest），并与
  交付的 `slvs.node` 二进制对应；
- 不得只提供“上游链接”而无法保证对应版本/构建；source offer 的文本与获取
  方式需 Legal 接受。

### 4.3 Provenance / SBOM / 签名

- provenance：记录 sourceCommit/buildId/profile、编译器/依赖、构建环境；
- SBOM：CycloneDX/SPDX，覆盖 `slvs.node`、libslvs/SolveSpace、传递依赖、
  native 库、基础镜像；license allow/deny 结果；
- artifact scan：证明 `slvs.node` 只在允许的 profile（SaaS/独立 GPL plugin），
  不在 default/on-prem/Delivery root；
- signature/attestation：若进入发布/分发，产物/镜像/SBOM 需可验签并绑定 digest；
- D26 把生产 registry/SBOM/signature/attestation 转未来发布里程碑，但**若 LAN
  交付已构成 distribution，notice/source offer 等 GPL 义务不能由工程单方后置**；
  SBOM/签名/attestation 是否属于发布门由 Legal/Release 决定，工程不得宣称
  “D26 已豁免”。

### 4.4 代码边界与交付形态

- 保持 Slvs 为独立 GPL C-ABI plugin/worker，不进入 `imodeljs.node`、默认包、
  on-prem 产物或 Delivery root；
- 不把 `slvs.node` 与 proprietary 代码的链接/聚合关系自行判定为“安全”；
  derivative/aggregation 由 Legal 判断；
- 若无法满足 notice/source offer，移除/隔离 Slvs，使用 stub/无 solver
  fail-closed；不得回退到 in-process libslvs；
- on-prem/default 继续禁止 libslvs；绳墨 N6 未研发，不能作为当前替代证据。

---

## 5. 当前 stop-ship 与 Stage 1 处理

### 5.1 当前 stop-ship 不解除

- 含 `slvs.node` 的 artifact 在**对外分发**（含客户/合作伙伴 LAN/on-prem、
  公开下载、registry 发布）前仍为 **stop-ship**；
- 现有预览 artifact 的隔离/撤回/通知/source offer 补救由 Legal/Release 决定，
  工程不得自行处置或宣称已合规；
- Legal/Release L1–L8 未签，N7 真实 artifact 3/3 FAIL 未关闭；
- 开发-only 例外仍不恢复（owner 2026-12-01/D26）。

### 5.2 Stage 1 本地/LAN 的允许边界（Proposed）

在 Legal 书面确认“内部使用”边界前，建议：

1. **仅单法人内部、受控 LAN**；不向客户、合作伙伴、承包商、关联公司或其他
   法人交付 artifact/镜像/安装包；
2. 不开放对外 artifact 下载/registry；不发布/tag；不 on-prem/default；
3. 保留 `slvs.node` 的 stop-ship 标记与 artifact 清单；
4. 若需要向另一法人 LAN 交付，先取得 Legal 的 distribution 结论与合规包
   （§4），否则改用 stub/无 solver 或移除/隔离 Slvs；
5. 所有“内部使用”主张记录实体/人员/访问/交付边界与审计证据；
6. 不以 N6 未来绳墨、D26 生产项后置或“开发环境”作为当前合规依据。

### 5.3 D26 后置项的正确解读

D26 将以下项移出 Stage 1 入口、转未来发布里程碑：

- 生产云/公网、生产 OAuth/OIDC、registry/K8s 集群/多架构、远端 CI；
- 签名 SBOM/attestation、生产 cgroup/seccomp 证明等生产工件。

**但 D26 不豁免**：

- 若 LAN 交付构成 distribution，GPLv3 的 notice/source offer/Corresponding
  Source 义务；
- 若对外分发，ADR-G0-19 的 stop-ship/SBOM/签名/许可证门；
- on-prem/default 禁止 libslvs 的红线；
- Legal 对内部使用/分发事实的判定。

工程不得把“D26 不要求生产 SBOM/签名”解释为“LAN 交付无需 GPL 合规”。

---

## 6. 选项与推荐

| 方案 | 内容 | 结论 |
|---|---|---|
| A（推荐，Stage 1） | 仅单法人内部使用/受控 LAN；不向其他法人交付 artifact；`slvs.node` 保持 stop-ship；Legal 书面确认内部使用边界 | 可作为 Stage 1 本地/LAN 的最小姿态；不等于合规 |
| B | LAN 交付给另一法人/客户前，先取得 Legal distribution 结论，并完成 notice/source offer/provenance/SBOM/scan（按需签名/attestation） | 只有在 Legal 判定构成 distribution 且合规包完成后可用；当前未满足 |
| C | 移除/隔离 Slvs，使用 stub/无 solver fail-closed；LAN 交付不含 GPL | 最安全的工程回退；牺牲 solver 能力，需产品/HITL 接受 |
| D | 等待 N6 绳墨替换后再 LAN 交付 | 长期方向；N6 未研发，不能作为当前证据 |
| E | 工程自行判定“内部使用/聚合即合规”并继续分发 | **拒绝**；必须 Legal/Release 签字 |

**推荐**：Stage 1 采用 **A**，并把任何超出单法人内部受控 LAN 的交付视为
潜在 distribution，fail-closed；若 Legal 判定 LAN 交付构成 distribution，切换
到 **B**（完成合规包）或 **C**（移除/隔离 Slvs）。不宣称任何方案已合规。

---

## 7. Failure criteria

出现任一即判失败/stop-ship（发现即不得宣称完成/合规）：

- 向客户/合作伙伴/承包商/关联公司/其他法人交付含 `slvs.node` 的 artifact，
  而没有 Legal distribution 结论与合规包；
- 把单法人内部使用的主张用于客户 LAN/on-prem/对外下载；
- 交付产物缺 COPYING/notices/source offer/Corresponding Source（若构成
  distribution）；
- source offer 无法对应实际二进制/构建，或源码不可获取/不可复现；
- SBOM/签名/attestation 被宣称已完成但无真实文件/验签记录；
- `slvs.node` 进入 default/on-prem/Delivery root；
- 用 N6 未来绳墨、D26 后置项或“开发-only”作为当前合规依据；
- 工程自行判定链接/聚合/衍生边界并对外分发；
- 现有 stop-ship artifact 未按 Legal/Release 处置即继续分发；
- 宣称“GPL 合规/内部使用已豁免/Stage 1 已通过”。

---

## 8. Rollback

- 移除/隔离 Slvs plugin，使用 stub/无 solver；solver 稳定 fail-closed
  `SOLVER_UNAVAILABLE`；**不得回退 in-process libslvs**；
- 关闭对外 artifact 下载/registry/发布；保留 legal hold；
- 回退打包/发布配置；不删除既有 artifact 记录；按 Legal 处置；
- 若已向某方交付，按 Legal 意见停止/补救/通知；保留证据；
- 不因回滚宣称 on-prem/SaaS 合规或 Stage 1 通过。

---

## 9. 仍需的签字与关闭证据

> 以下均**尚未取得**；本文件不预填人名/日期/结论。

| 角色 | 必须签什么 | 当前状态 |
|---|---|---|
| **Owner** | D27 已记录“按内部使用/分发事实处理”；仍需 Stage 1 入口 go/no-go，以及是否接受仅内部使用/LAN 边界 | 方向已批；入口未签 |
| **Legal** | 单法人内部使用 vs LAN/客户交付是否构成 GPLv3 convey/distribution；notice/source offer/Corresponding Source 的范围与文本；现有 `slvs.node` artifact 处置；L1–L8 | **未签** |
| **Release owner** | 无 release/tag/publish；artifact 隔离/撤回/处置；若分发/发布的 SBOM/签名/attestation 门 | **未签** |
| **Security owner** | provenance/SBOM/artifact scan/attestation（若发布/分发） | **未签** |
| **ARB/native owner** | Slvs 独立 plugin/worker、SaaS-only profile、N8 sandbox 边界；**不是** GPL 法律意见 | 未签/未关闭 |

**关闭证据（Proposed）**：

1. Legal 书面意见：内部使用/分发事实矩阵与结论（覆盖 S1–S8）；
2. 若构成 distribution：COPYING/notices、source offer、Corresponding Source
   归档与可复现构建记录；
3. 真实 artifact default/on-prem/SaaS 3/3 profile gate PASS；
4. artifact scan 证明 `slvs.node` 只在允许 profile，不进入 default/on-prem/
   Delivery root；
5. SBOM（CycloneDX/SPDX）+ license allow/deny 结果（按 Legal/Release 要求）；
6. provenance（sourceCommit/buildId/profile）+ 签名/attestation（若发布/分发）；
7. 现有 artifact 处置记录与无 release/tag/publish 证据；
8. Owner/ARB/Legal/Release/Security 的对应签字。

---

## 10. 口径冲突与开放项

1. **D27“N7/GPL 按内部使用/分发事实处理” vs 无 Legal 结论**：D27 是处理方向，
   不是 Legal 判定；当前不能把 N7/GPL 标为已关闭。
2. **D26 后置生产 SBOM/签名/attestation vs GPL 义务**：D26 只把生产发布工件
   移出 Stage 1 入口；若 LAN 交付构成 distribution，notice/source offer/
   Corresponding Source 不能由工程单方后置。SBOM/签名/attestation 是否属于
   发布门由 Legal/Release 决定，工程不得自行豁免。
3. **N6 未来绳墨 vs 当前 SolveSpace**：N6 未研发，不能作为当前合规/替代证据；
   on-prem/default 仍禁止 libslvs。
4. **当前 artifact 含 `slvs.node` vs 本地/LAN 内部使用**：内部使用不等于合规；
   对外分发仍 stop-ship；现有预览 artifact 处置未关闭。
5. **“内部使用”可能被误读为 GPL 豁免**：GPL 义务主要由 convey 触发，不是
   “内部使用即无义务”；单法人/承包商/关联公司边界需 Legal 认定。
6. **GPL 非 AGPL**：网络访问本身不当然构成 convey；不得套用 AGPL 的网络条款，
   也不得据此宣称 SaaS 一定合规。
7. **现有证据为公开脱敏摘要**：真实 artifact 3/3 FAIL、L1–L8 未签；任何
   “已合规/已解决”表述都不成立。

---

## 11. 不宣称

- 不宣称 GPL 合规、内部使用已获法律豁免、LAN 交付已合规；
- 不宣称 N7 已通过、真实 artifact 已可分发、Legal/Release L1–L8 已签；
- 不宣称 N6 绳墨可用/可替代 Slvs；
- 不宣称 Stage 1 已进入、可发布/on-prem/default；
- 不改变 G0/G1/G2/G3；Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
