# MAP AG0 决策包（2026-12-05；Owner 批准于 2026-12-05）

> 性质：**AG0 决策与 ADR 范围包**。不是商业 Gate、不是实现授权、不是发布计划。
> 批准后只启动 AG1 的身份/草图域/契约工作；不批准任何新 feature family。
>
> **Owner 批准记录**：Owner **chenjinxian** 于 **2026-12-05** 按本包推荐批准
> **MAP-D1..D22 全部选项**、**冲突裁决 C-1..C-13**、**ADR-MAP-01/02（按独立
> 红队复核修订后的版本）**、**单行道登记册 OW-1..17**。批准范围说明：
> - 这是 **Owner 合并签字**（沿用 D28 口径），**不产生独立 ARB/Security/Legal
>   意见**；ARB 栏记为 owner-acting。
> - **许可项（C-8 Slvs/GPL、C-9 STEP/InterOp/OCCT、OW-10 blocked-license）仍为
>   blocked，须独立 Legal 书面结论**；Owner 批准不等于许可放行，相关实现/接线
>   不得开始。
> - **D1-2 范围修订**：Owner 批准把 **recipe SDK（用户/agent 自定义特征）** 与
>   **STEP in/out 作为商用首日目标** 纳入范围修订方向；但 **recipe 产品化与
>   STEP 实现/接线仍须分别在获批轨道与 Legal 结论后启动**，当前只做契约设计
>   与可逆的法务/采购评估。
> - **D1-4**：presence/comments 的**实现**仍需另一次 Owner 决定；本批准只覆盖
>   journal/事件/锚点预留。
> - **C-13**：MAP 独立**不修订** Stage 0b 前提（N7–N10、schema/port/ABI 冻结
>   时序）与 D27/N9-04 在 local/LAN 接受的非快照读；**全读面快照读为更严格的
>   未来目标**，其实现/冻结/Gate 效力须在 Stage 0b 前提关闭后另行确认。
>
> Gate 状态不变：**G0 NO-GO、G1 0/15、G2 未冻结、Stage 1 未启动。**
> 本包的 AG0 是 MAP 自己的 correctness 阶段，与商业 Gate 无关。
>
> 签字口径：Owner chenjinxian 可合并承担 S1–S10 责任（沿用既有 D28 口径），
> 但**不产生独立 ARB/Security/Legal 意见**；涉及许可（STEP/OCCT/GPL/InterOp）
> 的项必须有独立 Legal 结论，不能由本包替代。

---

## 0. AG0 范围与退出条件

### 0.1 AG0 必须交付（本包 + 两个 ADR 草案）

| 交付 | 状态 | 位置 |
|---|---|---|
| 决策包（本文件） | Proposed | 本文 |
| ADR-MAP-01 Feature/Op 分层与四平面 | Proposed draft | `ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md` |
| ADR-MAP-02 GeometryService 进程拓扑 | Proposed draft | `ADR-MAP-02-geometry-service-process-topology-DRAFT.md` |
| ADR 登记册（后续全部 ADR 的范围/依赖/owner） | Proposed | §4 |
| 既有决定冲突裁决表（K1/D1/D11/D17/D19/D20/D21/D23） | Proposed | §3 |
| 单行道登记册（未批准即停） | Proposed | §5 |
| 122 接口 registry（schema + 对账计划）+ 规格 needs-review 清单 | 待做（AG0 期间，退出前必须完成；完整 122 行归 AG2） | §6 |
| P0 不变量 → owner/harness/fixture 映射 | 待做（AG0 期间，退出前必须完成） | §7 |
| AG0 退出清单 | 待签 | §8 |

### 0.2 AG0 退出判据（全部满足才算 AG0 关闭）

1. MAP-D1..D22 每项有 Owner 签字的选择（A/B/C/自定义），或显式“推迟到指定
   阶段”并写明为什么现在不决定不会二次迁移；**例外：MAP-D2、D13、D15、
   D22、D14、D21、D17、D20 及 ADR-MAP-01/02 不可推迟，必须显式选择**
   （这些是 §2 的立即单行道）；
2. §3 的冲突项（尤其 **C-1 K1 plan A vs MAP-D2**，以及 C-2/C-9 的 D1-2 范围
   修订、C-13 的 Stage 0b/D27 关系）有明确裁决；未裁决则 AG1 只能做
   dual-read/分析/契约草案，不能写新引用、不能承诺产品范围；
3. ADR-MAP-01/02 评审通过（允许带修改）；§4 登记册中 AG1 需要的 ADR 已立项；
4. §5 单行道登记册被接受为 stop-the-line 规则；
5. **122 registry 的 schema + 对账计划 + needs-review 清单已生成**（机器可读，
   允许标注未决；**完整 122 行归 AG2/WP-06A**，与 MAP 一致，不在 AG0 要求全量）；
6. P0 不变量（MAP-I1..I9/I12..I24/I26）每一项有 owner + **可执行 harness
   骨架** + 至少一个 fixture 计划（与 MAP §8/WP-00 一致，不是仅写位置）；
7. **没有产品代码变更**；没有新 feature family 开工；没有冻结 manifest/
   schema/ports；
8. 所有签字/评审记录进入 `docs/architecture/`（公开、脱敏）；许可项有独立
   Legal 结论或显式 blocked。

**未满足第 1/2/3 条时：AG0 不关闭，只能做只读分析与 harness 骨架。**

---

## 1. 决策总表（MAP-D1..D22）

> 每项给出：问题 / 选项 / 推荐 / 不这么选的代价 / 回滚。Owner 在“选择”列
> 填 A/B/C/自定义+日期。全部为 Proposed；选择后才成为 decision record。

### MAP-D1 MAP 是否独立于 G0/G1/Stage 1
- 选项：A 独立 AG correctness 程序（推荐）；B 并入 G1；C 等 G1 关闭再启动。
- 推荐 A。理由：商业 Gate 证据会绑架架构顺序；MAP 的产物供 Gate 消费而非
  反向。代价 B/C：架构继续被证据/发布节奏拖着走。
- 回滚：无（组织方式）。

### MAP-D2 身份模型（最高优先级，见 C-1）
- 选项：A 维持 K1 plan A；B 升级为持久命名服务 + 签名仅 matcher（推荐）；
  C 先 K1 迁移后命名服务（双迁移）。
- **K1 plan A 的真实机制（不可误述为“无 ID”）**：ADR-G2-07 已包含
  additive 的实体/约束 `stableId`、持久 `regionId`、
  `RegionRef{sketchId, signature, regionId?, paramsVersion}`，签名是**精确
  resolver**（0/1/>1 fail-closed，禁止 area/index fallback）。因此 plan A
  并非“没有持久 ID”。
- **MAP-D2 的真正增量**：身份的**所有权与生命周期规则**——由持久命名服务
  统一分配并定义 split/merge/delete/copy/inherit/rename 规则，签名只作
  matcher；K1 的对称 spline 等签名碰撞不能靠 out-of-full 永久豁免，且命名
  服务覆盖 region 之外的 topology/body/part/mate。
- 推荐 B。代价 A：签名碰撞场景只能长期 fail-closed，且无法支撑装配/AI 的
  跨域身份；C 是双迁移。
- 回滚：**保持 fail-closed**，回退到 plan A 也必须由 Owner+ARB 显式修订
  ADR-G2-07，**不得静默恢复 signature-only 引用**；所有新引用 dual-read。

### MAP-D3 设计 vs 派生
- 选项：A BIS 内可变 body 为事实；B 设计记录 + 逻辑 output revision +
  immutable artifact store，content hash 只做缓存/校验（推荐）；C 全量
  content-addressed 作为输出身份。
- 推荐 B。C 的陷阱：hash 不是身份，版本/配置变化会改变 hash 但不改变逻辑
  输出；A 会让旧几何被下游当 current。
- 回滚：artifact store 未落地前 BIS body 标 stale/last-healthy 并阻断下游。

### MAP-D4 域模型
- 选项：A 一个 god graph 承载所有域；B typed domains 共享 identity/contracts，
  几何 Context 不按域切分（推荐）；C 每域独立几何栈。
- 推荐 B。曲面/钣金/框架必须复用同一 Context/op 库；但 Part Studio/Assembly/
  Drawing/Variable Studio 的文档/树/BOM 分开。
- 回滚：新域先以 definition-plane 扩展接入，验证共享服务是否足够。

### MAP-D5 output/body/part 身份
- 选项：A 单 body 输出 + ECInstanceId；B port + output revision + body-set/
  part/kind/topology/instance path（推荐）；C 只加 port 不加 body-set。
- 推荐 B。C 不足以表达 pattern/consume/keep/merge；A 是现状缺陷。
- 回滚：legacy 单输出合成 main port，双读迁移。

### MAP-D6 执行器
- 选项：A 线性 orderKey 链 + EDE；B ordered history + GeometryService +
  Context/OpRegistry/QueryEngine + ports/multi-output/body-set + 隔离异步
  （推荐）；C 自由拓扑 DAG。
- 推荐 B。C 丢失 pattern/insert/rollback/Final 的历史语义；A 无 ports/config/
  cursor/异步。EDE 仅可选存储/通知适配器。
- 回滚：先 in-MS 同接口实现，EDE 适配层保留只读投影。

### MAP-D7 command/undo
- 选项：A native BriefcaseTxns 为用户 undo；B durable command + session undo +
  changeset 三分离，opId/baseRevision/idempotency，direct edit 同 journal
  （推荐）；C 只用 OpLog。
- 推荐 B。push 清 native undo、OpLog 与 native 两套语义、direct edit 旁路，
  都必须靠三分离解决。
- 回滚：旧 OpLog 行映射为 durable command；push 边界显式 forward-revert。

### MAP-D8 契约
- 选项：A 21 类型手写多注册点；B interface registry + FeatureDefinition/
  OpDefinition + 参数/单位/Query 代数 + per-family migration（推荐）；
  C 单一 god manifest。
- 推荐 B。C 会把所有域塞进一个不可维护 schema；A 是现状 9+ 注册点漂移。
- 回滚：21 类型作为迁移子集先入 registry，不冻结为最终全集。

### MAP-D9 solver/kernel 可替换
- 选项：A 各 feature 直接调 kernel；B op-level versioned capability/
  conformance + 显式 upgrade/remap，sketch solver 契约 AG1 先冻（推荐）；
  C 先冻结 ACIS 永远不换。
- 推荐 B。C 违背 TrueForm 战略；A 使 TrueForm/绳墨不可插拔。
- 回滚：单后端 version-pin + 未支持 capability fail-closed；第二后端只在
  命名可用时做 differential。

### MAP-D10 config/assembly/AI 上下文
- 选项：A 后置；B config definitions + ConfigContext + DocumentRef/
  WorkspaceRef/OccurrencePath 现在定义，UI 后置（推荐）；C 只做 ConfigContext。
- 推荐 B。C 缺 configured properties/visibility/input propagation，AG6 会
  再改契约；A 是二次迁移。
- 回滚：config overlay 双读；无 active config 时退化为单树。

### MAP-D11 数据最小集
- 选项：A label/partition 发现；B typed tabs/version refs/paramsVersion +
  变量/查询变量 + 122 registry 先行，Where Used/delete-protection 契约先行
  实现 AG6（推荐）；C 等 Assembly 再定。
- 推荐 B。C 让 Assembly/Drawing 没有 tab 地基。
- 回滚：legacy Part Studio scope 双读合成 tab。

### MAP-D12 特征广度冻结
- 选项：A 继续加 feature；B AG0–AG5 不新增 family，AG1/AG2 退出前不得冻结
  manifest/schema/ports（推荐）；C 只做 1C 并行。
- 推荐 B。C 允许 WP-17 代表 pilot 在 AG6 并行，但不等于提前开 1C 全量。
- 回滚：pilot 失败只删 pilot，不改架构。

### MAP-D13 Feature/Op 分层（ADR-MAP-01）
- 选项：A feature evaluator 直接调 kernel；B FeatureDefinition/Instance →
  GeometryOp SPI → kernel，feature 只调用 op，55 op 共享 Context/Query/
  OpResult/provenance（推荐）；C 照搬 Onshape `op*` 函数为后端 API。
- 推荐 B。C 把 FeatureScript authoring API 误当后端 API；A 是 21 个几何单体。
- 回滚：旧 evaluator 包成 op adapter，逐族迁移。

### MAP-D14 参数/Query/单位一等
- 选项：A 各 feature 自造数值/选择；B ValueWithUnits/表达式/变量/查询变量/
  Tolerance/QuerySpec/SelectionSpec 是核心契约，122 接口统一使用（推荐）；
  C 后置到 1C。
- 推荐 B，且**契约上移到 AG1**（与求解器契约同批评审）。C 是所有尺寸二次
  迁移；A 是 per-feature 解析器。
- 回滚：旧 number 字段按单位默认值双读迁移。

### MAP-D15 四平面与 EDE 角色（ADR-MAP-01）
- 选项：A EDE 为执行器；B BIS 文档 / definition / modeling(GeometryService) /
  projection(viewer/materialized) 四平面，EDE 只做可选存储/通知适配器
  （推荐）；C EDE 为 projection。
- 推荐 B。C 概念错误：EDE 是 element/relationship 存储通知，不是渲染投影；
  A 已被 S1/S3 证伪（同步、无 ports/cache/config/cursor、回调越界）。
- 回滚：EDE 保留只读存储/通知，执行收敛到单一 evaluator。

### MAP-D16 自定义特征策略
- 选项：A 不做；B recipe SDK（注册 op 声明式组合 + version pin + origin/
  trust/recipeHash + 结构式沙箱），AI agent 是一等 recipe 作者（推荐）；
  C FeatureScript 级语言平台。
- 推荐 B。**范围说明**：recipe SDK 属于 custom-feature 能力，**须 Owner 显式
  修订 D1-2** 才能作为产品能力；在获批前只做内部 FeatureDefinition/契约
  设计，用户/agent 自定义 recipe 的产品化推迟到获批轨道。C 是多年语言厂商
  投入，FeatureScript 语言平台仍为可选 1D 轨道；A 使“自定义特征”不可复用/
  不可分享。
- 回滚：recipe 先内部使用，分享/签名后置；不影响内建 feature。

### MAP-D17 装配/mate connector 边界
- 选项：A 全部后置 AG6；B mate connector 是 Part Studio 一等输出实体，身份
  AG1/AG2 冻结；mates/3D solver/Assembly UI 后置 AG6，独立 solver-neutral
  3D 契约（推荐）；C 用草图求解器做 mate。
- 推荐 B。A 让 15+ 消费接口二次迁移；C 概念错误（2D sketch solver ≠ 3D
  装配约束求解）。
- 回滚：mate connector 以 feature + typed port 落地，mate 定义记录后置。

### MAP-D18 协同演进路线
- 选项：A 直接多写者 OT/CRDT；B v1 单写者多读者 → v1.x presence/comments
  独立服务零几何写 → 多写者仅 server-authoritative op stream（推荐）；
  C 永远单写者。
- 推荐 B。A 与 kernel 求值不兼容；C 放弃 Onshape 级协同目标。WP-10 现在
  预留 per-op events/锚点/租约交接。**presence/comments 的实现须另一次
  Owner 决定**（D1-4 同样排除它们出 Phase 1），本包只预留 journal/事件/锚点。
- 回滚：presence/comments 可独立关闭，不影响单写者基线。

### MAP-D19 工程图/PMI 锚点与可视化
- 选项：A 后置全部；B 锚点 = TopologyRef + 全平台唯一共享 Tolerance DTO；
  drawing pin 精确 revision；artifact 携带网格化参数与边分类（推荐）；
  C 每域自造公差/边分类。
- 推荐 B。C 让公差模型三域分裂、渲染器猜边分类、渲染公差污染质量金标。
- 回滚：drawing/PMI 实现后置不影响契约；旧 artifact 无显示元数据时标 unknown。

### MAP-D20 文件互操作路线
- 选项：A 不做 STEP；B 互操作 = job-plane 翻译 + modeling-plane import op +
  document-plane artifact；首日 = STEP in/out + STL out + DXF in/out + 图片/
  CSV；STEP 双轨评估（ACIS InterOp ∥ 商业 SDK），OCCT fallback 须 Legal，
  自研仅长期；import = import feature + 重生成 ID + re-import remap（推荐）；
  C 自研 STEP reader 作为近期路线。
- 推荐 B。C 诚实量级是多人年且生态脏文件是主战场，不能当近期方案；A 上不了
  真实用户。**范围说明**：“STEP 商用首日硬需求”是**产品范围承诺**，须显式
  修订 D1-2/ADR-G0-07 范围；在 Legal 批准前**不得排期实现或接线**，当前仅
  做**可逆的**法务/采购评估与契约设计。
- 回滚：翻译器可替换；import 未就绪前 blocked-license fail-closed，不伪造
  STEP 能力。

### MAP-D21 求解器中立与交互
- 选项：A 批量同步求解即可；B 求解器契约 AG1 冻结（WP-02B），参数/单位/
  公差契约上移 AG1 同批评审；拖动增量求解/accept-as-driven 诊断/推断
  provenance 是一等能力；子元素绑定创建时持久；SLVS 专有物不过 backend
  边界（推荐）；C 永远 libslvs。
- 推荐 B。A 不是专业草图；C 违背绳墨战略且 GPL/on-prem 不可解。
- 回滚：libslvs 仅 SaaS plugin；诊断/拖动可分级上线，但契约不降级。

### MAP-D22 GeometryService 进程拓扑（ADR-MAP-02）
- 选项：A 进程内 MS 模块为终态；B 同机 GS 进程池 + MS 拥有 briefcase/
  writeback，MS 解析 QuerySpec 后下发，GS 不回调不持 briefcase handle；
  先 in-MS 同接口再进程池；拒绝 worker-threads-only 作崩溃隔离；artifact
  走 CAS + 脏端口物化；revision={changesetId,journalSeq,sessionId,branchId}；TileRpc 预览
  通道不变（推荐）；C 全远程服务；D worker threads。
- 推荐 B。A/D 在 native abort/SEH 时杀宿主（已证）；C 增加网络 RTT 与部署
  复杂度，仅 scale-out 备选。**revision token = {changesetId, journalSeq,
  sessionId, branchId}**；journalSeq 依赖 command journal（AG4），故须在
  WP-18/WP-11（AG3）之前先交付**最小持久单调 journal sequence（AG2 契约期）**，
  否则 snapshot-token 验收推迟 AG4。写回必须带 sourceToken+baseRevision 并在
  事务内重查，不一致零写入。
- 回滚：协议 transport-agnostic；in-MS 与进程池同语义，可灰度切换。

---

## 2. 立即需要 Owner 选择的 6 个单行道

如果本周只能签少数项，按此顺序（不签就停对应工作）：

| 顺序 | 决策 | 不签的代价 | 可测失败判据（触发即停） | 回滚 |
|---|---|---|---|---|
| 1 | **MAP-D2 身份模型**（C-1） | 所有新引用/region/topology/mate 都是临时身份，后续必二次迁移 | 任何新引用使用局部 int/面积下标/未决 plan-A 语义 | 保持 fail-closed + dual-read，显式修订 ADR-G2-07 |
| 2 | **MAP-D13/D15 Feature/Op + 四平面**（ADR-MAP-01） | 继续 21 个几何单体 + EDE 三路径不可收敛 | feature evaluator 直接调 kernel / 出现第二执行权威 | 旧 evaluator 包 op adapter；EDE 保留只读存储/通知 |
| 3 | **MAP-D22 GeometryService 进程拓扑**（ADR-MAP-02） | 进程内 native 崩溃继续威胁宿主；GS 回调/版本漂移；stale 写回 | GS 持 handle/回调；无 sourceToken+baseRevision 校验的写回；worker-threads 当隔离 | in-MS 同接口可灰度回退；协议 transport-agnostic |
| 4 | **MAP-D14/D21 参数契约上移 AG1** | 先冻求解器后补单位 = 全尺寸二次迁移 | 在参数/单位/公差契约前冻结数值字段 `paramsVersion` | 旧 number 字段按默认单位双读迁移 |
| 5 | **MAP-D17 mate connector 身份** | 15+ 接口 params 二次迁移 | mate connector 身份未冻结就冻结消费接口 params | mate connector 以 feature+typed port 落地，mate 定义后置 |
| 6 | **MAP-D20 STEP 路线双轨启动** | 商用首日无 STEP，无法上真实用户 | 在 Legal/范围修订前承诺 STEP 产品范围或接线 InterOp | 仅可逆法务/采购评估；不承诺范围、不写代码 |

每项的 owner 均为 **chenjinxian**（合并承担，但不产生独立 ARB/Legal 意见）；
失败判据触发即停止对应 WP 的新写入，回到该行的回滚路径。

---

## 3. 与既有 Owner/ARB 决定的冲突裁决表

| # | 冲突 | 现状决定 | MAP 建议 | 必须谁裁决 | 未裁决时的允许动作 |
|---|---|---|---|---|---|
| C-1 | **K1 plan A vs MAP-D2** | ADR-G2-07：Owner+ARB approved plan A（additive stableId + 持久 regionId + RegionRef + 签名精确 resolver + fail-closed，M5 持久命名服务后置） | 升级 B：把身份**所有权/生命周期**交给持久命名服务，签名仅 matcher；不是“从无到有造 ID” | Owner + ARB（明确修订 ADR-G2-07） | 只做 dual-read/分析/W4 corpus；新引用不得写死 plan-A 语义 |
| C-2 | D1-2 同时排除 **FeatureScript 与 Custom Features** | Phase 1 不做 FeatureScript，也不做 Custom Features | **这是范围修订**：recipe SDK（可复用/可分享的用户/agent 自定义特征）属于 custom-feature 能力，**须 Owner 显式修订 D1-2** 才能作为产品能力；FeatureScript 语言平台仍为可选 1D 轨道 | Owner（显式修订 D1-2） | 只做内部 FeatureDefinition/契约设计；**用户/agent 自定义 recipe 的产品化推迟到获批轨道**，不实现语言运行时 |
| C-3 | D1-4 排除 presence/comments/实时协同 | Phase 1 单写者，presence/comments/实时协同也排除 | **只做 journal/事件/锚点预留**；presence/comments 的**实现**须另一次 Owner 决定，不在本包默认放开 | Owner（单独决定） | 只加 journal 字段/事件/锚点契约，不实现 presence/comments |
| C-4 | D11 / ADR-G2-02/05 现状 | ADR-G2-02 已允许 **每特征 N 个输出**；ADR-G2-05 已规定 history-ordered DAG + EDE 仅存储/通知 + **canonical = feature-owned port/edge elements** | MAP 的**增量**是：运行时执行器（GeometryService/op runtime）、**body-set/part/artifact**、preview/fault；**不是**“从单输出到多输出”。**须显式决定 canonical port elements 是否保留**（建议：保留为存储模型，执行权威迁到 GeometryService；输出身份引用 port elements） | Owner + ARB（修订 ADR-G2-02/05，明确 canonical port elements 去留） | 端口契约可扩展，legacy main 双读；canonical port elements 暂不改动 |
| C-5 | D17/K1 region 签名 | 同 C-1 | 同 C-1 | 同 C-1 | 同 C-1 |
| C-6 | D19 / ADR-G2-01 manifest + **D1-5 Manifest-first** | 单一 manifest + paramsVersion + Manifest-first | 改为 interface registry + FeatureDefinition/OpDefinition + 参数/Query 代数；**组合改变的是 manifest 结构，不是其 single-source 权威**——仍须一份版本化 Manifest-first 来源生成/校验 MCP 等消费方 | Owner + ARB（修订 ADR-G2-01，含 D1-5） | 21 类型先作迁移子集，不冻结全集 |
| C-7 | D20 / ADR-G0-10、C7 操作组 | 操作组是唯一 undo 单位，**允许一个逻辑组包含多个物理事务**（含 EDE indirect writes） | 强化为 durable command/session undo/changeset 三分离 + direct edit 同 journal；**保留“一逻辑组可含多物理事务”，不改成“一组=一 EditTxn”** | Owner + ARB（修订 ADR-G2-04/08；如需改组事务语义须另 reopen ADR-G0-10） | 保留 C7，产品接线后评估 |
| C-8 | D21/D23 / ADR-G2-06 solver | SolveSpace SaaS-only，ShengMo 未来；**Slvs 必须独立专用 worker，GPL plugin 边界** | 一致：求解器契约 AG1 冻结 + 中立 IR；**禁止把 Slvs 装入 MS 或通用 GS worker**；GPL/on-prem 姿态不变 | Owner + Legal（确认中立 IR 与 GPL/专用 worker 边界兼容） | 只做契约/IR，不改许可姿态 |
| C-9 | ADR-G0-07 互操作 + D1-2 排除 STEP/IGES/Parasolid | mesh+DXF first，STEP blocked-license；D1-2 亦排除/推迟 STEP | **法务/采购评估与 ADR-G0-07 兼容**，但“STEP 商用首日硬需求”是**产品范围承诺**，**须显式修订 D1-2/ADR-G0-07 范围**；在 Legal 批准前**不得排期实现或接线** | Owner + Legal + 采购（显式范围修订） | 仅做**可逆的**法务/采购评估与契约设计；不写 InterOp 代码、不承诺产品范围 |
| C-10 | ADR-G0-08 drawing 后置 | drawing/PMI 后置，禁 facet 伪造 | 一致：只冻锚点/公差契约 | Owner + ARB | 契约先行，不实现 drawing |
| C-11 | ADR-G0-09 进程模型 | per-document actor 方向，含 C5/C7/router/canary 前提 | **GS 进程池是独立的 native-worker 崩溃隔离，不是 per-document actor 的落地**；actor 前提不变；唯一可写 MS 保留 | Owner + ARB（ADR-MAP-02） | 先 in-MS 同接口；actor 前提不动 |
| C-12 | D28 合并签字 | Owner 承担 S1–S10 | 沿用，但许可项仍需独立 Legal | Owner + Legal | 不把合并签字当独立法务意见 |
| C-13 | **Stage 0b 时序与 D27/N9-04** | Stage 0b 要求 N7–N10 不得延后、schema/port/ABI 冻结须在 Stage 0b 出口且签字后；D27/N9-04 在 local/LAN 范围接受**非快照读** | **MAP 独立不等于修订这些决定**：AG1 的契约“冻结”在 Stage 0b 前提未关闭前**不产生实现/冻结/Gate 效力**；**全读面快照读是更严格的未来目标**，不自动改写 D27 的局部范围接受 | Owner + ARB（显式修订或声明为更严格未来目标） | 只做设计评审/契约草案；不动 Stage 0b 约束，不宣称快照读已全覆盖 |

**任何一行未裁决，MAP 对应 WP 只能做只读/原型，不得进入产品写路径。**

---

## 4. ADR 登记册（AG0 立项；后续按依赖推进）

| ADR | 范围 | 依赖 | 何时需要 | 状态 |
|---|---|---|---|---|
| ADR-MAP-01 Feature/Op 分层与四平面 | D4/D6/D13/D15；EDE 角色；geometry Context | 无 | AG0（本包附草案） | Proposed draft |
| ADR-MAP-02 GeometryService 进程拓扑 | MAP-D22；EvalRequest/ArtifactManifest；文档锚点解析/op 内查询；stale-base 防护；CAS；revision | ADR-MAP-01 | AG0（本包附草案） | Proposed draft |
| ADR-MAP-03 持久身份与引用服务 | MAP-D2/D5；SketchVertex/Region/Topology/Body/Part/Mate 身份；K1 修订 | C-1 裁决 | AG1 第 1–2 周 | **Owner approved 2026-12-05** |
| ADR-MAP-04 参数/单位/表达式/公差 | MAP-D14/D21；ValueWithUnits/变量/查询变量/Tolerance | ADR-MAP-01 | AG1 契约期（与求解器同批） | **Owner approved 2026-12-05** |
| ADR-MAP-05 求解器中立 IR 与交互 | MAP-D21；SketchSolveResult/SketchOutput；拖动/诊断/推断 | ADR-MAP-04 | AG1 | **Owner approved 2026-12-05** |
| ADR-MAP-06 Query/Selection 代数 | MAP-D14；QuerySpec/SelectionSpec/有序/传播/Query Variable | ADR-MAP-01/03 | AG1 骨架 → AG2 完整 | **Owner approved 2026-12-05** |
| ADR-MAP-07 122 接口 registry 与 feature/op SDK | MAP-D8/D16；FeatureDefinition/OpDefinition/recipe | ADR-MAP-01/06 | AG2 | **Owner approved 2026-12-05** |
| ADR-MAP-08 ordered history 与直接编辑 | MAP-D6/D7；insert/delete/reorder/rollback/suppression；direct feature | ADR-MAP-01/02/07 | AG3 | **Owner approved 2026-12-05** |
| ADR-MAP-09 命令/undo/协同预留 | MAP-D7/D18；durable command/session undo/changeset；events/锚点/交接 | ADR-MAP-08 | AG4 | **Owner approved 2026-12-05** |
| ADR-MAP-10 kernel/solver 可替换与能力矩阵 | MAP-D9；op-level capability；五类高风险 spike；TrueForm 阶梯 | ADR-MAP-01/02 | AG5（spike 可提前） | **Owner approved 2026-12-05** |
| ADR-MAP-11 互操作与导入身份 | MAP-D20；ImportExportJob；import feature；re-import remap；IO SPI | ADR-MAP-03 + AG3 | AG3（法务/采购先行） | **Owner approved 2026-12-05（实现仍 blocked 待 Legal）** |
| ADR-MAP-12 mate/3D solver/装配边界 | MAP-D17；MateDefinition；10 类 DOF；实例变换 | ADR-MAP-03 + AG6 | AG6 | **Owner approved 2026-12-05** |
| ADR-MAP-13 config definitions | MAP-D10；configured properties/visibility/input propagation | ADR-MAP-07 + WP-12A | AG2 契约 → AG6 实现 | **Owner approved 2026-12-05** |
| ADR-MAP-14 Part 元数据/工程图锚点/可视化 | MAP-D19；PartProperties；Tolerance 共享；artifact 显示元数据 | ADR-MAP-03/04 | AG2 契约 | **Owner approved 2026-12-05** |

**每个 ADR 必须含**：背景事实、决策、方案比较、后果、迁移/回滚、验收、
不宣称、owner/ARB/Legal 签字块。公开仓只放脱敏事实。

---

## 5. 单行道登记册（未批准即 stop-the-line）

| # | 单行道 | 批准要求 |
|---|---|---|
| OW-1 | 把局部整数/面积下标/未决 plan-A 语义写进新引用 | MAP-D2/C-1 裁决前禁止 |
| OW-2 | 在参数/单位/公差契约前冻结 `paramsVersion`/manifest 数值字段 | MAP-D14/D21 同批评审前禁止 |
| OW-3 | 在 QuerySpec 前把选择存成裸 FaceRef/数组或前端猜传播 | MAP-D14/ADR-MAP-06 前禁止 |
| OW-4 | feature evaluator 直接调 kernel / 无 op 层 | ADR-MAP-01 前禁止 |
| OW-5 | GeometryService 持 briefcase handle 或回调；写回无 sourceToken/baseRevision 校验 | ADR-MAP-02 前禁止 |
| OW-6 | mate connector 身份未冻结就冻结消费接口 params | MAP-D17 前禁止 |
| OW-7 | import 无 origin/imported + 重生成 ID；翻译进 MS 事件循环 | MAP-D20/ADR-MAP-11 前禁止 |
| OW-8 | 多写者 OT/CRDT；presence 写几何事务；锚点按行号 | MAP-D18 前禁止 |
| OW-9 | 五类内核高风险族未 spike 就宣称专业 1A/1B 完成 | WP-13 spike 前禁止 |
| OW-10 | 接 blocked-license（InterOp/healing/STEP/GPL on-prem） | 独立 Legal 书面结论前禁止 |
| OW-11 | EDE/legacy/plan-gated 三路径长期并存为执行权威 | ADR-MAP-01 收敛计划前禁止新写路径 |
| OW-12 | 122 registry 未生成就宣称接口覆盖 | WP-06A 前禁止 |
| OW-13 | 子元素绑定在 solve 时 nearest-point 重绑 | MAP-D21/WP-02A 前禁止 |
| OW-14 | 渲染公差进入测量/质量/导出金标；边分类由渲染器猜测 | MAP-D19/WP-07 artifact 元数据前禁止 |
| OW-15 | **stale/faulted geometry 被消费为 current**（MAP-D3/I1） | 任何下游（BOM/导出/装配/AI/预览提交）读到 stale/faulted 即停；只读 valid output revision |
| OW-16 | **mutation 无 opId/baseRevision/idempotency**（MAP-D7/I3） | 任何写路径缺 command envelope 即停；重试必须幂等、stale base 拒绝 |
| OW-17 | **写回缺 source revision 校验**（MAP-D22/I26） | 任何 GS/异步写回未在事务内重查当前 token+写租约+resolution digest 即停；不一致零写入 |

---

## 6. AG0 期间必须产出的两份机器可读清单（退出前完成）

> **已交付（2026-12-05）**：
> - `docs/parity/part-studio-interface-registry.schema.json`（registry 行 schema）
> - `docs/parity/part-studio-interface-needs-review.json`（needs-review/live-required 清单）
> - `docs/architecture/PART-STUDIO-INTERFACE-REGISTRY-RECONCILIATION-2026-12.md`（对账计划）
> 完整 122 行 registry 在 AG2/WP-06A 生成。以下为生成规则。

1. **122 接口 registry（schema + 对账计划；完整 122 行归 AG2/WP-06A）**：
   - 输入：Part Studio 规格（158 页/150 语义/122 非概念；56+81+16=153 分域
     子集未对账）；
   - 字段：`interfaceId, family(S1/S2/F1/F2/F3/X), variant, availability,
     targetDto, paramsVersion(占位), ports(占位), defaults+evidence(doc-explicit/
     doc-implied/live-required/needs-review), acceptanceRef, migrationRef,
     contractHash`；
   - 输出：`docs/parity/part-studio-interface-registry.json`（或 `docs/
     architecture/` 下机器可读文件，AG1 定位置）+ 对账说明（153 vs 122 的
     去重依据）。
2. **needs-review/live-required 清单**：§3.12.23 的 5 项冲突 + 全部散项；
   每项有 owner、需要的 live 证据、未决前不得冻结的字段。
   `skConstraint` 绑定/`ConstraintType` 全集/`skImage` 返回值冲突单列。

**这两份清单未生成前，不得冻结任何接口 schema。**

---

## 7. P0 不变量 → owner/harness 映射（AG0 期间补全，退出前完成）

> **已交付（2026-12-05）**：可执行 harness 骨架（工具脚手架，非产品代码）：
> - `scripts/map-harness/invariants.json`（23 个 P0 不变量 → owner/harness/
>   fixture/negative/acceptance 映射，全部 status=not-run）
> - `scripts/map-harness/corpus-manifest.json`（23 个 corpus suite 登记，全部 skeleton）
> - `scripts/map-harness/validate.mjs`（结构自检，可 CI 调用）
> 自检命令：`node scripts/map-harness/validate.mjs` → PASS（23 个 P0 不变量
> 映射完整、23 个 corpus suite 登记）。**该 PASS 只证明 harness 骨架自洽，
> 不是任何架构不变量通过证据。**
>
> 下表为同一映射的可读版本；机器可读以 `invariants.json` 为准。

| 不变量 | 内容（一句话） | 建议 owner 角色 | harness/fixture 位置（AG1 定） |
|---|---|---|---|
| MAP-I1 | design/derived 分离，下游只读 valid revision | 后端架构 | eval-separation fixtures |
| MAP-I2 | 持久引用都是 name，0 silent retarget | 身份服务 | W4 + adversarial corpus |
| MAP-I3 | command envelope 幂等 | 后端 | retry/stale-base tests |
| MAP-I4 | ordered history + 依赖 DAG + typed ports | 执行器 | dirty-closure/cycle/port tests |
| MAP-I5 | output/body-set/part 带 revision | 身份服务 | 多输出消费/失效 |
| MAP-I6 | config 全链上下文 | 数据面 | config override/stale-cache |
| MAP-I7 | 契约版本化可迁移 | 契约注册表 | manifest hash/migration/N-1 |
| MAP-I8 | snapshot-consistent 读 | 后端 | revision equality/read purity |
| MAP-I9 | durable command/session undo/changeset 三分离 | 后端+前端 | group/push/agent batch |
| MAP-I12 | 迁移/restore dry-run/verify/rollback | 数据面 | old fixture/restore matrix |
| MAP-I13 | preview/commit 同 plan、fault 持久、partial 不冒 valid | 执行器 | preview parity/zero-write/fault |
| MAP-I14 | 跨文档/版本/配置引用无 head fallback | 数据面 | ref resolver negative |
| MAP-I15 | 写/Agent 授权/审计/quota/HITL | 安全 | authz/audit/quota negative |
| MAP-I16 | 草图域完整 + solve 契约 | 草图/求解器 | 13-kind + DOF + solve corpus |
| MAP-I17 | 数值/尺寸带单位/表达式，变量 history 行 | 参数服务 | units/dimension/variable matrix |
| MAP-I18 | Query/Selection 代数 + 解析状态 | 查询引擎 | qCreatedBy/splitBy/ordered/传播 |
| MAP-I19 | feature→op、OpResult/provenance、direct edit 入历史 | 执行器 | op conformance/no-direct-kernel |
| MAP-I20 | body-set/part 生命周期与 lineage | 身份服务 | kind transition/consume/pattern |
| MAP-I21 | 单 evaluator，EDE 仅存储/通知 | 执行器 | 三路径收敛证据 |
| MAP-I22 | 拖动/诊断/推断/绑定持久 | 草图交互 | drag 会话/诊断/推断 fixtures |
| MAP-I23 | import feature + 重生成 ID + 可替换翻译 | 互操作 | import undo/re-import remap/mesh 保真 |
| MAP-I24 | mate connector 一等输出身份 | 身份服务 | ≥3 消费接口 round-trip |
| MAP-I26 | GS 无回调、revision={changesetId,journalSeq,sessionId,branchId}、CAS+预算 | GeometryService | crash 只杀 worker/snapshot token/bytes 预算 |

P1 项（I10/I11/I25/I27/I28）在 AG2 起陆续纳入，但契约字段必须现在预留。

---

## 8. AG0 退出签字块

| 项 | Owner | ARB（独立意见） | Legal（许可项） | 日期 | 结果 |
|---|---|---|---|---|---|
| MAP-D1..D22 全部决策 | **chenjinxian 已批准** | owner-acting（非独立意见） | 涉许可项 blocked | 2026-12-05 | **Approved** |
| C-1 K1 plan A 修订 | **chenjinxian 已批准（升级 B）** | owner-acting | — | 2026-12-05 | **Approved** |
| C-2/C-9 D1-2 范围修订 | **chenjinxian 已批准方向** | owner-acting | STEP/InterOp 待独立结论 | 2026-12-05 | **方向批准；实现/接线仍 blocked** |
| C-3 presence/comments | **chenjinxian 已批准仅预留** | owner-acting | — | 2026-12-05 | **实现须另行决定** |
| C-13 Stage 0b/D27 关系 | **chenjinxian 已批准** | owner-acting | — | 2026-12-05 | **Approved（快照读为未来目标）** |
| ADR-MAP-01 | **chenjinxian 已批准** | owner-acting | — | 2026-12-05 | **Approved（按复核修订版）** |
| ADR-MAP-02 | **chenjinxian 已批准** | owner-acting | — | 2026-12-05 | **Approved（按复核修订版）** |
| 单行道登记册 OW-1..17 | **chenjinxian 已批准** | owner-acting | OW-10 blocked | 2026-12-05 | **Approved** |
| 122 registry（schema + 对账计划）+ needs-review 清单 | **已生成本包配套文件** | — | — | 2026-12-05 | **见 §6 配套 JSON/计划** |
| P0 不变量 owner/harness 映射 + 可执行 harness 骨架 | **已生成本包配套文件** | — | — | 2026-12-05 | **见 §7 配套 harness** |
| STEP 双轨评估启动 | **chenjinxian 已批准启动** | owner-acting | 待独立结论 | 2026-12-05 | **评估可启动；实现 blocked** |
| **AG0 整体关闭** | **chenjinxian** | owner-acting | 许可项 blocked | 2026-12-05 | **见下方结论** |

**AG0 关闭结论（2026-12-05）**：在以下前提下，**AG0 视为关闭、允许进入
AG1（身份/草图域/契约/原型）**：

1. MAP-D1..D22、C-1..C-13、ADR-MAP-01/02、OW-1..17 均获 Owner 批准；
2. §6 的 registry schema + 对账计划 + needs-review 清单已生成（完整 122 行
   归 AG2/WP-06A）；
3. §7 的 P0 不变量 owner/harness 映射与**可执行 harness 骨架**已生成并通过
   自检（见配套 `scripts/map-harness/`）；
4. 全程无产品代码变更、无新 feature family、无 manifest/schema/ports 冻结；
5. **许可项（C-8/C-9/OW-10）保持 blocked**，直到独立 Legal 书面结论；这些
   轨道（Slvs 分发、STEP/InterOp 实现、OCCT 引入、GPL on-prem）不在 AG1 开放。
6. D1-2 的 recipe 产品化、D1-4 的 presence/comments 实现，各需单独 Owner
   决定后才开放。

**未获上述全部满足前，AG0 不关闭；只允许只读分析、harness 骨架、ADR/契约草案。**

---

## 9. 不宣称

- 不宣称 AG1 已启动实施/任何商业 Gate 关闭；AG0 关闭仅指 MAP 的 correctness
  阶段，不是 G0/G1/Stage 1；
- 不宣称 122 接口已覆盖、专业级已完成、STEP 可用、ShengMo 可用；
- 不宣称多用户/HA/发布就绪；
- 不把本包当独立 ARB/Legal 意见；许可项仍 blocked；
- 不在许可/范围获批轨道外实现 recipe 产品化、STEP/InterOp、presence/comments；
- 不改产品代码、不冻结 schema/manifest/ports、不新增 feature family。
