# 独立 Legal 评审问题包：ACIS、libslvs GPL 与 TrueForm（2026-12-06）

> 状态：**L1 问题清单（Proposed / open）。本文不是法律意见、不是许可结论、不是供应商授权、不是合规结论、不是 Gate、不是实现授权、不是发布授权。**
> 日期：2026-12-06
> 用途：提交独立 Legal 的书面评审输入；供工程、Owner、Release 在取得书面结论前保持 fail-closed。
> 范围：ACIS 2025.1.0.1 授权范围与符号分类；libslvs GPL-3.0-only 的交付形态；TrueForm 第二后端、SAB 与双后端分发；公开仓证据边界。
> 证据边界：只使用公开/脱敏事实；不含私有源码、私有路径、密钥、供应商保密条款文本、客户数据或 native 构建证据。需要更细证据时，由独立 Legal 在受控证据区按 NDA/need-to-know 查阅。
> 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动；无 release**。本文不改变任何 Gate 结论。

---

## 0. 使用说明与效力边界

### 0.1 给独立 Legal 的说明

1. 请 Independent Legal 基于适用法律、供应商合同/许可条款与本文事实独立判断；不要把 Owner、ARB、工程负责人的方向性批准当作事实前提或法律结论。
2. 请逐项书面回答，并尽可能引用许可条款、法律依据或供应商书面确认；请标注事实假设、保留意见、适用范围、部署形态、版本、有效期与复审触发条件。
3. 需要供应商确认的，请明确哪些问题必须由供应商书面回复，哪些可由 Legal 基于现有材料判断；不要把工程侧的“可运行”“原生 smoke 通过”“头文件分类”当作授权证据。
4. 本文是公开仓脱敏版本。逐符号清单、供应商往来、许可协议原文、构建/分发记录等敏感材料在受控证据区；独立 Legal 可按 Q-25 的访问安排查阅。
5. 如本问题包的事实描述与合同/许可原文冲突，以合同/许可原文为准；请指出冲突点，不要默认工程描述正确。

### 0.2 Owner 批准不替代 Legal

- Owner 对 ADR-MAP-10、ADR-0021 的 TaperFaces 切片、ADR-MAP-11 的 STEP 范围修订方向、D27 的 N7/GPL 处理方向等作出的批准，是**产品/架构方向批准**，不是法律意见，也不是供应商授权、合规结论、发布授权或 Stage 1 入口。
- 上述批准文件本身均声明不替代 Legal；本文再次明确：**Owner 批准不替代 Legal，ARB 的 owner-acting 签字也不构成独立法律意见。**
- 在独立 Legal 出具书面结论前，相关能力继续按 `blocked-license` / `blocked-kernel` 处理；不得因为 Owner 已批准方向而把“方向已批”写成“许可已清”“已合规”“可分发”或“Gate 已通过”。

### 0.3 本文不提供的结论

本文只列事实、开放问题、受影响的工程决策、所需书面结论和当前 fail-closed 状态。本文**不**判断：

- 某个符号/API 是否属于授权范围；
- 某次交付是否构成 GPLv3 的 convey/distribution；
- ACIS 产物是否可再分发、是否需要出口分类；
- TrueForm 是否可读取/写入 SAB，或是否可与 ACIS 同包分发；
- 公开仓的某个名称/计数是否可以披露。

这些问题全部留给独立 Legal 书面回答。

---

## 1. 事实基线（公开/脱敏）

### 1.1 ACIS 授权与符号审计事实

1. **授权版本**：工程授权记录中的 ACIS 版本为 **2025.1.0.1**。
2. **授权产品**：工程记录显示仅授权 **3D ACIS Modeler + ACIS Polyhedra**。
3. **未授权能力**：3D InterOp、STEP、IGES、healing、tolerant stitch 不在授权内；公开审计记录其在运行时返回 “Not authorized”，且属于产品级门控，不是构建配置开关。
4. **BRepCore 符号审计摘要**：工程侧对 BRepCore 的 ACIS SDK 符号审计为 **76 个符号**，分类如下：

| 工程分类 | 数量 | 符号/说明 | 证据状态 |
|---|---:|---|---|
| allowed | 74 | 工程审计标为 Modeler/Polyhedra 范围内 | **工程分类；未经供应商/ Legal 逐符号确认** |
| needs-review | 1 | `api_set_mesh_manager_to_default`，无类别标签 | 未分类；不得作为新能力依据 |
| adr-blocked | 1 | `api_sheet_thicken`；SDK 头文件标 Modeler，ADR-0021/ADR-MAP-10 标 Interop-blocked | 分类冲突；不得接线 |
| **合计** | **76** | 逐符号明细留在受控证据区，不在公开仓展开 | 不是供应商授权清单 |

5. **分类冲突**：`api_sheet_thicken` 的 SDK 头文件归类与 ADR 的 `blocked-license` 判断不一致；工程没有把任何一方当作最终法律结论。
6. **无标签符号**：`api_set_mesh_manager_to_default` 在工程审计中没有类别标签；是否属于 Modeler、Polyhedra 或其他组件未确认。
7. **Polyhedra 名称映射**：授权文本使用产品/功能名称，SDK/运行时使用组件、文件、API 名称；工程缺少供应商确认的名称映射表。
8. **CATIA-CGM 运行时授权**：工程审计提示 Polyhedra 路径可能涉及 CATIA-CGM 运行时授权/名称映射；是否实际依赖、是否包含在 2025.1.0.1 中均未确认。
9. **SPAAcisDs 内部间接调用**：BRepCore/Modeler 操作可能间接调用 ACIS 运行时数据存储组件 `SPAAcisDs`；间接调用是否被授权、是否有独立条款、是否允许随产物分发均未确认。此处仅出现组件名，不含路径、哈希或构建信息。
10. **当前产品门禁（仅工程事实）**：
    - Thicken/ThickenSheet 在 public core/editor/web 入口返回 `blocked-license`；
    - DeleteFaces 的 face 路径返回 `blocked-kernel`，edge-only 删除保留；
    - STEP/IGES/healing/InterOp 未接线、无翻译器、标 `blocked-license`；
    - native 运行时握手已实现（X-07 退出项，2026-12-06）：公开 addon 暴露
      `getPSBRepInterfaceVersion`/`getPSBRepOperationCount`/`isPSBRepCompatible`，
      core/editor 在 native 前校验 loaded binary；**X-07 例外仍 open**：G3
      （2026-12-07）已完成 N3C 握手正向/缺失与 N3E editor IPC 门隔离栈 PASS；
      N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口真栈、发布产物携带/记录
      新 addon、托管 native CI、进程内 `_nativeDb` 旁路未做（N7-FIX3，2026-12-07
      已补齐 public core 非 op 入口），N9C 隔离栈仅 N3B narrow PASS；
    - native ctest/真栈 e2e 未证明全部入口关闭；不得宣称 S-11 关闭。
11. **ACIS 分发**：当前无书面 Legal 结论覆盖再分发权、第三方通知、出口分类、目标市场/部署形态；含 ACIS 的 MS 产物仅限受控内部/评估使用，不对外分发。

### 1.2 libslvs GPL 事实

1. libslvs/SolveSpace 为 **GPL-3.0-only**；当前以 `slvs.node`（NAPI addon）形式进入 modeling-server 产物。
2. 当前政策为“仅纯云 SaaS / 单法人内部使用”；**on-prem/客户端交付是红线**（X-08 open）。
3. 当前公开取用的产物包含 `slvs.node`，但产物内没有 GPL COPYING/NOTICE/VENDOR、source offer 或第三方 notices；N7 remediation 的 synthetic gate 17/17，但真实 artifact 的 default/on-prem/SaaS 三 profile 为 3/3 FAIL；Legal/Release L1–L8 未签。
4. Owner D27（2026-12-02）批准“按内部使用/分发事实处理”的推荐方向；该批准**不是 Legal 意见、不是合规结论、不是发布授权**，也未关闭 X-08。
5. 绳墨（ShengMo）尚未研发，是未来 backend；不能作为当前 GPL 合规或替代证据。
6. 当前对外分发为 **stop-ship**；内部使用是否构成 GPL 豁免或降低义务，须由 Legal 判断；工程不得把内部使用当作合规依据。

### 1.3 TrueForm / SAB 事实

1. TrueForm（真形）是私有自研几何内核，长期目标是第二后端；当前为 **M0 脚手架**，没有拓扑/曲线/曲面/布尔/序列化/tessellation 的产品级可用证据。
2. 当前生产几何持久化是 **ACIS SAB**；`BRepData` 尚无 `format/kernel/writer/minReader` 标签。TrueForm 是否读取/写入 SAB、还是从 `params` 重求值，尚未裁决。
3. 没有双后端一致性语料、迁移/回滚证据、SAB 策略或 ARB 签字；TrueForm 不得作为生产默认后端，也不得作为规避 ACIS/STEP 许可或分发限制的依据。
4. 公开仓不含 TrueForm 源码；只有合同/架构文档。本文不把 TrueForm 的“私有”当作任何法律结论，也不把它当作 clean-room 证明。

### 1.4 公开仓证据边界

1. 公开仓禁止出现：私有源码、私有仓路径、宿主绝对路径、密钥/凭据、供应商保密条款文本、客户数据、native 二进制、native 构建日志/哈希/未脱敏 provenance。
2. 本文只使用：产品名、组件名、公开 API 标识符、版本号、计数、公开文档相对路径。本文不含供应商价格、合同条款原文、客户名称、符号逐项明细、构建产物指纹。
3. `BRepCore`、`SPAAcisDs`、`Polyhedra`、`CATIA-CGM`、`api_sheet_thicken`、`api_set_mesh_manager_to_default` 仅作为技术标识符出现；如果供应商合同/NDA 将这些标识符或计数视为保密，按 Q-12/Q-25 立即改版脱敏。
4. 任何更细的证据只进入受控证据区，由独立 Legal/供应商审计按 NDA/need-to-know 查阅；公开仓不复制。

### 1.5 当前 fail-closed 总表（工程事实，不是法律结论）

| 对象 | 当前工程状态（2026-12-06） | 当前允许 | 当前禁止/未证明 | 相关问题 |
|---|---|---|---|---|
| ACIS Modeler+Polyhedra 基线 | 仅维持现有已用能力；不新增符号/op/组件 | 现有授权范围内行为（工程口径） | 新能力扩张、对外分发、on-prem/客户端/SaaS | Q-01、Q-02 |
| `api_sheet_thicken` / Thicken | public core/editor/web `blocked-license`；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open（真栈 N9C N3B narrow + G3 N3C 握手正向/缺失与 N3E editor IPC 门；N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口、发布产物、托管 CI、进程内 `_nativeDb` 旁路未做；N7-FIX3 已补齐 public core 非 op 入口） | 无 | 产品接线、IPC/编辑器可达、对外；native 全入口关闭未证明 | Q-03 |
| `api_set_mesh_manager_to_default` | `needs-review`；不新增调用/暴露 | 仅现有间接调用待复核 | 新能力依据、新暴露、未经分类的 Polyhedra 路径 | Q-04 |
| Polyhedra / CATIA-CGM / SPAAcisDs | 仅类别级使用；名称映射/运行时授权未确认 | 现有 Polyhedra tessellation 行为（工程口径） | 新组件依赖、未确认运行时、对外分发 | Q-05–Q-07 |
| STEP/IGES/healing/InterOp | 未接线；无翻译器；`blocked-license` | 无 | 导入/导出/转换、UI/API 承诺、近似 healing 冒充 | Q-08 |
| 含 ACIS 的 MS 产物分发 | 仅受控内部/评估；无法务书面结论 | 内部/评估 | 对外 SaaS、on-prem、客户端、公开下载、registry | Q-09–Q-12 |
| libslvs / `slvs.node` | 对外分发 stop-ship；仅单法人内部/受控 LAN | 内部受控使用（待 Legal 确认边界） | on-prem/客户端/客户/合作伙伴/关联公司交付 | Q-13–Q-18 |
| TrueForm | M0；不接产品写路径；无 SAB/双后端/迁移证据 | 合同/架构研究 | 产品路径、SAB 写入、双写、cutover、对外宣称可用 | Q-19–Q-22 |
| Owner/ARB 批准 | 方向批准，不是 Legal/供应商授权 | 方向约束 | 作为许可已清、合规、可分发、Gate 通过的依据 | Q-23–Q-25 |

---

## 2. 问题清单（共 25 项）

| 组 | 范围 | 问题编号 | 数量 |
|---|---|---|---:|
| A | ACIS 授权范围与符号分类 | Q-01–Q-08 | 8 |
| B | 分发、出口与公开披露 | Q-09–Q-12 | 4 |
| C | libslvs GPL | Q-13–Q-18 | 6 |
| D | TrueForm / SAB / 双后端 | Q-19–Q-22 | 4 |
| E | 书面结论与治理 | Q-23–Q-25 | 3 |
| **合计** | | | **25** |

### A. ACIS 授权范围与符号分类

#### Q-01 授权产品、版本与更新范围

- **事实**：工程授权记录版本为 ACIS 2025.1.0.1；仅记录 3D ACIS Modeler + ACIS Polyhedra；InterOp/STEP/IGES/healing/tolerant stitch 未授权。
- **需回答**：
  1. 请确认授权产品/功能的准确名称、版本、平台、席位/部署限制。
  2. 2025.1.0.1 的补丁/小版本/升级是否在授权内？版本 pin 如何影响分发与审计？
  3. “3D ACIS Modeler”是否覆盖 SDK 头文件归类为 Modeler 的全部 API？“ACIS Polyhedra”是否覆盖 tessellation/facet/mesh manager 相关 API？
  4. 开发/CI/评估使用与生产/分发使用是否有不同条款？
- **影响的工程决策**：内核能力矩阵、符号 allowlist、ACIS 升级策略、SBOM/发布清单。
- **所需书面结论**：L-01（授权范围/版本/更新）。
- **当前 fail-closed 状态**：仅按 Modeler+Polyhedra 现有能力运行；不新增未授权能力；不对外分发。

#### Q-02 76-symbol 审计与 74 个 allowed

- **事实**：工程审计 76 个 BRepCore ACIS SDK 符号；74 个标 allowed、1 个 needs-review、1 个 adr-blocked；该分类不是供应商/Legal 确认，逐符号明细在受控证据区。
- **需回答**：
  1. 74 个 allowed 是否可整体视为 Modeler+Polyhedra 授权内？
  2. 是否存在头文件标 Modeler、但运行时实际调用 InterOp/healing/其他付费组件的符号？如何识别？
  3. 是否需要供应商逐符号书面确认，还是类别级确认 + 运行时检查即可？
  4. 若某个 allowed 符号实际越界，已构建/已分发的产物如何处理？
  5. 76/74/1/1 的计数与两个待裁决符号名是否可在公开仓保留？
- **影响的工程决策**：SolidKernel/PSBRep allowlist、op 暴露、ctest 门、发布 SBOM、公开披露。
- **所需书面结论**：L-02（符号/类别映射与例外）。
- **当前 fail-closed 状态**：不新增 op；两个待裁决符号不得作为新能力依据；对外分发 blocked。

#### Q-03 `api_sheet_thicken` 的分类冲突

- **事实**：`api_sheet_thicken` 的 SDK 头文件标 Modeler；ADR-0021/ADR-MAP-10 基于原生测试注记将其标为 InterOp-blocked / `blocked-license`。public core/editor/web 入口已 fail-closed；native 运行时握手已实现（X-07 退出项），但 X-07 例外仍 open：G3（2026-12-07）已完成 N3C 握手正向/缺失与 N3E editor IPC 门隔离栈 PASS；N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口、发布产物、托管 native CI 与进程内 `_nativeDb` 旁路未做（N7-FIX3 已补齐 public core 非 op 入口），native 侧可达性未被完整运行时证据证明关闭。
- **需回答**：
  1. 以哪个分类为准：SDK 头 Modeler、ADR 的 InterOp-blocked、还是独立 sheet-thicken 许可？
  2. 该 API 是否需要 3D InterOp 或其他未授权组件的运行时授权？是否因输入/选项不同而落入不同授权类别？
  3. 若头文件分类与许可事实不一致，供应商是否提供书面更正？工程能否依赖头文件分类？
  4. 在 Legal 结论前，native 层应移除、加门，还是仅保持产品入口 fail-closed？
- **影响的工程决策**：Thicken 是否永久关闭/改道；native op 去留；钣金/曲面规划；能力账本。
- **所需书面结论**：L-02 的专项子结论（`api_sheet_thicken` 授权类别与允许用途）。
- **当前 fail-closed 状态**：`blocked-license`；不接线；不对外；native 运行时握手已实现（X-07 退出项），但 X-07 例外仍 open（真栈仅 N3B narrow，其余入口未证明关闭）。

#### Q-04 `api_set_mesh_manager_to_default` 无标签

- **事实**：该符号在工程审计中无类别标签，登记 `needs-review`；可能与 mesh manager/tessellation/Polyhedra 初始化有关，但未确认。
- **需回答**：
  1. 该符号属于哪个授权产品/功能？
  2. 是否为 Polyhedra tessellation/显示/质量属性所必需？若禁用，是否影响已授权能力？
  3. 对无标签符号，默认法律规则是 deny 还是 allow？能否以“未标记即 Modeler”推断？
  4. 当前产品是否直接/间接调用？若调用，是否需要立即隔离？
- **影响的工程决策**：tessellation/mesh 初始化；Polyhedra 路径；fail-closed 设计；渲染/质量属性。
- **所需书面结论**：L-02 的专项子结论（无标签符号分类与临时规则）。
- **当前 fail-closed 状态**：`needs-review`；不新增调用/暴露；工程识别现有间接调用并评估隔离；对外 blocked。

#### Q-05 Polyhedra 名称映射

- **事实**：授权文本使用产品/功能名称；SDK/运行时使用组件、文件、API 名称；工程缺少供应商确认的映射表。Polyhedra 是 tessellation/facet 相关能力的授权类别。
- **需回答**：
  1. 请提供/确认 “ACIS Polyhedra” 授权名称与 SDK API、运行时组件、文件/模块名称的映射。
  2. 该映射是否覆盖所有 tessellation/facet/mesh manager 路径？是否存在别名/遗留名称？
  3. 若运行时组件名称与授权名称不一致，以哪个为准？是否需要逐组件书面确认？
- **影响的工程决策**：符号 allowlist、SBOM 组件命名、供应商审计、运行时检查。
- **所需书面结论**：L-03（Polyhedra 名称映射，可公开摘要）。
- **当前 fail-closed 状态**：仅类别级使用；不新增未映射组件；对外 blocked。

#### Q-06 CATIA-CGM 运行时授权

- **事实**：工程审计提示 Polyhedra 路径可能存在 CATIA-CGM 运行时授权/名称映射问题；尚未确认是否实际依赖、是否包含在 2025.1.0.1 中。
- **需回答**：
  1. 任何 ACIS Polyhedra/tessellation 路径是否需要 CATIA-CGM 运行时授权？
  2. 若需要，是否包含在当前授权包？如不包含，需何种许可、分发/出口/通知义务？
  3. 运行时如何检查授权？无授权时是否 fail-closed？容器/CI/无 GUI 环境是否不同？
  4. 若不需要，请书面确认，以便关闭该风险项。
- **影响的工程决策**：Polyhedra 可用性；打包/部署；第三方通知/出口；供应商审计。
- **所需书面结论**：L-03（CATIA-CGM 授权范围与条件，或不适用确认）。
- **当前 fail-closed 状态**：不依赖 CATIA-CGM 专项路径开发新能力；现有 Polyhedra 路径保持现状并标注未确认；对外 blocked。

#### Q-07 SPAAcisDs 内部间接调用

- **事实**：BRepCore/Modeler 操作可能间接调用 ACIS 运行时数据存储组件 `SPAAcisDs`；间接调用是否被授权、是否有独立条款、是否允许随产物分发均未确认。此处仅出现组件名，不含路径/哈希/构建信息。
- **需回答**：
  1. 授权是否覆盖由已授权 API 间接发起的 `SPAAcisDs` 调用？还是需要独立授权？
  2. 是否有进程/宿主/分发限制（例如仅特定容器、仅服务端、不得客户端交付）？
  3. 运行时许可检查在容器/CI/无 license server 环境下如何表现？失败是否 fail-closed？
  4. `SPAAcisDs` 是否属于可再分发组件？需要哪些 notices？
- **影响的工程决策**：打包/进程拓扑；SaaS/on-prem/客户端；SBOM/notices；运行环境。
- **所需书面结论**：L-03（间接调用与运行时组件的授权/分发结论）。
- **当前 fail-closed 状态**：不新增直接调用；现有间接调用按 Modeler 基线处理但未法律确认；对外分发 blocked。

#### Q-08 STEP/IGES/healing 未授权与 clean-room 替代

- **事实**：3D InterOp/STEP/IGES/healing/tolerant stitch 不在授权内；公开审计记录运行时 Not authorized；工程未接线、无翻译器。TrueForm 自研 STEP reader 仅长期战略，未批准、未实现。Owner 已批准 STEP 作为商用首日范围修订方向，但明确不是许可结论/接线授权。
- **需回答**：
  1. 请确认无任何评估/开发/生产权利使用 ACIS InterOp/STEP/IGES/healing；构建/链接头文件、调用样本、内部测试是否同样禁止？
  2. 清洁室自研 STEP reader/writer 是否需要 ACIS 许可？是否受专利/商业秘密/格式规范许可限制？
  3. 第三方商业翻译器（HOOPS Exchange/CAD Exchanger 类）或 OCCT 路线需要哪些书面许可/通知/出口结论？Legal 是否要求供应商尽调？
  4. 若未来获得 InterOp 许可，现有 blocked 能力如何解除？需要哪些产品/分发门？
- **影响的工程决策**：导入导出路线；TrueForm IO；第三方 SDK 评估；能力账本；发布承诺。
- **所需书面结论**：L-04（禁止使用范围 + 允许的 clean-room/第三方路径条件）。
- **当前 fail-closed 状态**：`blocked-license`；不接线；不对外承诺；Owner 方向不改变该状态。

### B. 分发、出口与公开披露

#### Q-09 ACIS 运行时再分发与部署形态

- **事实**：当前 MS 产物包含 ACIS 运行时；工程无对外分发，仅内部/评估使用。无书面 Legal 结论覆盖再分发权、第三方通知、出口分类、目标市场/部署形态。候选部署形态包括单法人内部、SaaS、私有云/VPC、on-prem、客户端/本地安装、容器镜像、评估/试用。
- **需回答**：
  1. 哪些部署形态构成 ACIS 运行时再分发/分发？SaaS 用户仅网络访问是否不同？客户自管 VPC/私有云是否视为分发？
  2. 若允许，需要哪些 EULA/第三方 notices/flow-down/使用限制？是否允许容器镜像/备份/缓存/本地 briefcase？
  3. 是否允许客户端/本地安装 ACIS 运行时？是否允许 on-prem？是否需要单独商业条款？
  4. 当前内部/评估使用是否需要额外记录/限制？
- **影响的工程决策**：打包/发布；on-prem/客户端可行性；客户合同；SaaS 架构。
- **所需书面结论**：L-05（按部署形态列出的再分发授权与条件）。
- **当前 fail-closed 状态**：内部/评估 only；不对外分发、不 on-prem、不客户端；release blocked。

#### Q-10 第三方通知、SBOM、供应商审计记录

- **事实**：当前无 SBOM/签名/许可证扫描门；ACIS 组件清单不完整；公开仓不能包含供应商保密条款。供应商审计可能需要符号/组件/版本/分发记录。
- **需回答**：
  1. ACIS/CATIA-CGM/SPAAcisDs 需要哪些版权/许可/第三方 notices？放在何处（产品/镜像/文档）？
  2. SBOM 需覆盖哪些字段/组件层级？是否可公开？哪些只能留在受控证据区？
  3. 供应商审计需要保留哪些记录（授权版本、符号清单、构建/分发记录、用户/部署范围）？保留多久？
  4. 公开仓的发布记录可以包含哪些脱敏摘要（版本、组件名、计数、结论编号）？
- **影响的工程决策**：SBOM/发布清单/法务通知；公开仓披露；审计准备。
- **所需书面结论**：L-05/L-07（notices/SBOM/审计记录要求与公开边界）。
- **当前 fail-closed 状态**：无对外分发；SBOM/notices 未实现；公开仓仅高层事实。

#### Q-11 出口分类

- **事实**：目标市场未定；无出口分类结论；ACIS/CATIA-CGM/TrueForm 可能涉及不同分类。公开仓不含受控技术数据细节，但符号名/组件名/版本可能敏感。
- **需回答**：
  1. ACIS 2025.1.0.1、CATIA-CGM 运行时、TrueForm 是否受出口管制？分类编号/管辖机构？
  2. 是否有目的地/最终用户/最终用途限制？SaaS/on-prem/客户端/云区域是否有差异？
  3. 公开仓披露版本/符号名/组件名是否构成受控技术数据出口？需要哪些审查？
  4. 若分类未定，工程应保持哪些默认限制？
- **影响的工程决策**：目标市场；部署区域；客户准入；公开文档；发布。
- **所需书面结论**：L-06（出口分类与限制，或不适用确认）。
- **当前 fail-closed 状态**：不对外分发；不收集客户数据；公开仓仅高层事实；市场未定。

#### Q-12 公开仓可披露范围与供应商保密

- **事实**：本文包含 ACIS 版本 2025.1.0.1、组件名 BRepCore/SPAAcisDs/Polyhedra/CATIA-CGM、两个符号名、76/74/1/1 计数。这些是工程审计的高层事实；未包含许可文本、价格、客户信息、源码、路径、哈希、构建日志。
- **需回答**：
  1. 上述版本/组件名/符号名/计数是否受供应商 NDA/保密条款限制？公开仓能否保留？
  2. 若不能，最小可公开集合是什么（例如仅“授权范围内/外”类别，不含符号名）？
  3. 公开仓引用供应商许可条款名称/条款号是否允许？是否需要 Legal 预审？
  4. 受控证据区向独立 Legal/供应商审计开放的条件是什么？
- **影响的工程决策**：本文可发布版本；docs 索引；供应商关系；审计。
- **所需书面结论**：L-07（公开披露的最大范围与脱敏规则）。
- **当前 fail-closed 状态**：本文按“API 标识符 + 高层计数”处理；未发布供应商保密文本；如 Legal 要求，立即改版脱敏。

### C. libslvs GPL

#### Q-13 单法人内部使用、承包商与关联公司

- **事实**：libslvs GPL-3.0-only；当前政策纯 SaaS/内部使用；`slvs.node` 为 NAPI addon。D27 Owner 方向“按内部使用/分发事实处理”不是 Legal 结论。可能主体包括单法人员工、承包商、关联公司、客户/合作伙伴。
- **需回答**：
  1. 单法人内部开发/测试/内部演示是否构成 GPLv3 convey？雇员/承包商的访问/复制边界如何判断？
  2. 关联公司/子公司/合资公司是否属于同一法人？向它们提供 artifact 是否构成 convey？
  3. 内部 CI/artifact 仓库/备份/灾备副本是否属于内部使用？需要哪些访问控制/审计？
  4. 若内部使用不构成 convey，是否仍有其他 GPL 义务（notices/source offer）？
- **影响的工程决策**：Stage 1 本地/LAN 范围；承包商/关联公司准入；artifact 分发；审计。
- **所需书面结论**：L-08（内部使用/convey 事实矩阵：主体/人员/交付/复制）。
- **当前 fail-closed 状态**：仅单法人内部/受控 LAN；不向客户/合作伙伴/承包商/关联公司交付 artifact；`slvs.node` 对外 stop-ship。

#### Q-14 LAN、客户、合作伙伴与 on-prem 交付

- **事实**：当前 Stage 1 目标本地+LAN；可能通过 LAN 提供镜像/zip/npm/安装包，或让另一方在自有环境运行。政策禁止 on-prem/客户端打包 libslvs，但 LAN 交付是否构成 convey 未定。
- **需回答**：
  1. LAN 内让另一法人/承包商/关联公司/客户获取/运行 artifact 是否构成 convey？
  2. 仅远程访问内部服务、不转移副本，是否不同？若可下载/缓存/复制，是否改变？
  3. 客户/合作伙伴 on-prem 安装是否构成 distribution？与 SaaS 的边界？
  4. 若构成 convey，最低合规包是什么（notices/source offer/Corresponding Source/安装信息）？
- **影响的工程决策**：LAN 交付；on-prem 产品；客户合同；Stage 1 入口。
- **所需书面结论**：L-08（LAN/on-prem/客户交付的 convey 结论与条件）。
- **当前 fail-closed 状态**：不对客户/合作伙伴/承包商/关联公司开放；不 on-prem/客户端；LAN 仅单法人受控。

#### Q-15 若构成 convey：合规包与衍生/聚合边界

- **事实**：GPLv3 §4/§5/§6/§10 的工程化清单已在 N7 文档列出；当前 artifact 缺 COPYING/NOTICE/source offer。`slvs.node` 作为独立 NAPI addon/worker；链接/聚合/衍生边界未由 Legal 判定。
- **需回答**：
  1. 若构成 convey，notice/source offer/Corresponding Source/Installation Information 的具体文本与范围？
  2. `slvs.node` 与 proprietary 主程序的插件/worker 架构是否可主张 aggregation？还是 derivative？请给出判断因素。
  3. 修改过的 libslvs/SolveSpace 是否需要发布修改源码？构建脚本/接口描述是否属于 Corresponding Source？
  4. 交付镜像/容器时，许可证/源码 offer 如何在镜像内可获取？
- **影响的工程决策**：打包/交付；source offer；SBOM/签名；产品架构（插件/worker）。
- **所需书面结论**：L-09（GPL 合规包与衍生/聚合边界）。
- **当前 fail-closed 状态**：对外 stop-ship；内部不交付；不以“插件/聚合安全”自行判定。

#### Q-16 纯 SaaS、网络访问、浏览器与本地 worker

- **事实**：当前政策“纯云 SaaS”；用户通过网络访问，不获得 object code 副本。但可能存在浏览器端 WASM/JS、本地 solver worker、客户端缓存、可下载组件。
- **需回答**：
  1. 仅网络访问、不转移副本，是否不构成 GPLv3 convey？与 AGPL 的网络条款有何区别？
  2. 浏览器交付 WASM/JS、下载 native addon、本地 worker 是否构成 convey？若代码在用户设备执行但未“交付”文件，如何判断？
  3. 客户可自行部署 solver worker/容器是否构成 distribution？
  4. 若 SaaS 输出包含 GPL 代码生成的几何/数据，是否触发 GPL 义务？
- **影响的工程决策**：SaaS 架构；客户端/WASM 计划；solver worker 部署；产品分发。
- **所需书面结论**：L-08（SaaS/浏览器/本地 worker 的 convey 分析）。
- **当前 fail-closed 状态**：仅纯 SaaS 姿态；不宣称合规；on-prem/客户端禁止。

#### Q-17 当前 `slvs.node` artifact 处置

- **事实**：当前公开取用的 MS 产物包含 `slvs.node`；产物无 GPL COPYING/NOTICE/VENDOR/source offer；N7 真实 artifact default/on-prem/SaaS 3/3 FAIL；L1–L8 未签。已有预览 artifact 可能已对外提供。
- **需回答**：
  1. 当前 artifact 在内部使用/评估/预览分发下分别应如何处理？是否需要立即停止/撤回/通知？
  2. 若已向第三方提供，需要哪些补救（source offer/notices/通知/删除）？期限？
  3. 在 Legal 结论前，工程能否继续使用现有 artifact 进行内部开发/测试？条件是什么？
  4. 移除 `slvs.node` 改用 stub/无 solver 是否足以消除 GPL 风险？已分发 artifact 的义务是否仍然存在？
- **影响的工程决策**：artifact 撤回/隔离；Stage 1；发布；客户通知；solver 能力。
- **所需书面结论**：L-10（现有 artifact 处置与补救方案）。
- **当前 fail-closed 状态**：对外 stop-ship；内部 only；不发布/tag；不宣称合规。

#### Q-18 ShengMo 替换后的 GPL 义务

- **事实**：绳墨（ShengMo）未研发，是未来 backend；不能作为当前合规依据。长期计划替换 libslvs。
- **需回答**：
  1. 替换 libslvs 后，是否自动消除已分发 artifact 的 GPL 义务？已分发副本的 source offer 是否仍需履行？
  2. 新版本不含 libslvs 是否即可视为无 GPL 义务？是否需要清理历史 artifact/镜像？
  3. 若未来重新引入 GPL 组件，是否需要新的 Legal 结论？
  4. 绳墨自身许可/分发/出口需要哪些结论？
- **影响的工程决策**：替换路线；历史 artifact；发布；产品许可姿态。
- **所需书面结论**：L-11（替换后的遗留义务与新内核许可要求）。
- **当前 fail-closed 状态**：不宣称绳墨可用/可替代；现有 libslvs 政策不变。

### D. TrueForm / SAB / 双后端

#### Q-19 TrueForm clean-room 来源与 IP 归属

- **事实**：TrueForm 为私有自研几何内核，长期第二后端；当前 M0。需证明其未使用 ACIS/Parasolid/CATIA-CGM 源码、反编译代码、受限资料或第三方机密。公开仓不含 TrueForm 源码，只有合同/架构文档。
- **需回答**：
  1. 需要哪些书面证据证明 TrueForm 是 clean-room 独立开发（开发记录、人员分离、代码审查、第三方组件清单）？
  2. 参与开发的人员/承包商是否需要 IP 归属/保密/竞业协议？是否有前雇主/第三方 IP 风险？
  3. TrueForm 是否包含任何 ACIS/Parasolid/CATIA-CGM 头文件、常量、错误码、数据结构或测试数据？如何审计？
  4. 若发现污染，补救/隔离/替换要求是什么？
- **影响的工程决策**：TrueForm 研发治理；代码审查；发布；第二后端可行性。
- **所需书面结论**：L-12（clean-room 证据标准与 IP 归属意见）。
- **当前 fail-closed 状态**：TrueForm 不接产品写路径；不作为许可规避；不宣称可用。

#### Q-20 SAB 读写兼容所需许可

- **事实**：当前生产持久化是 ACIS SAB；TrueForm 是否读取/写入 SAB 尚未裁决。两条路线：读取 SAB（需格式/许可/工程）或从 `params` 重求值/迁移。公开仓未含 SAB 规范/实现。
- **需回答**：
  1. TrueForm 实现 SAB reader/writer 是否需要 ACIS 许可/格式许可/供应商授权？
  2. SAB 格式规范/文档是否受保密/版权/专利限制？能否 clean-room 实现？
  3. 若 TrueForm 只读取 SAB 用于迁移，是否属于 ACIS 使用？是否需要分发许可？
  4. 若 TrueForm 写入新格式，旧 ACIS 后端无法读取时的回滚/分发义务？
- **影响的工程决策**：TrueForm M1/TF4；迁移/回滚；双后端；产品数据兼容。
- **所需书面结论**：L-13（SAB 兼容路线的许可结论）。
- **当前 fail-closed 状态**：ACIS SAB 唯一生产格式；TrueForm 不写产品数据；SAB 策略未裁决；M1 未启动。

#### Q-21 双后端分发与 ACIS 许可交互

- **事实**：目标架构允许 ACIS 基线 + TrueForm 第二后端；当前无第二个可用后端。可能同时分发 ACIS 与 TrueForm，也可能以 TrueForm 作为替代/规避路径。
- **需回答**：
  1. 同一产品同时包含 ACIS 与 TrueForm 是否允许？是否有许可/出口/notice 交互？
  2. 能否以 TrueForm 替代 ACIS 以规避 ACIS 分发限制？若不能，边界是什么？
  3. 双后端一致性/差异证据（benchmark/conformance）是否可以公开？是否涉及 ACIS 机密/商标？
  4. 客户数据在双后端间迁移/回滚是否触发额外许可/出口/隐私义务？
- **影响的工程决策**：双后端产品化；发布；基准/营销；客户迁移。
- **所需书面结论**：L-14（双后端分发/许可交互结论）。
- **当前 fail-closed 状态**：TrueForm M0；不双写；不切换；不作为规避；ACIS 单后端。

#### Q-22 TrueForm 自身许可、分发、出口与公开披露

- **事实**：TrueForm 为私有内核；未来可能作为产品组件/服务/独立 SDK 分发。其自身许可、开源/闭源策略、第三方依赖、出口分类未定。
- **需回答**：
  1. TrueForm 应采用何种许可/分发模式？是否需要开源？第三方依赖如何清理？
  2. TrueForm 的出口分类/目的地限制？与 ACIS 是否不同？
  3. 公开仓可以披露哪些 TrueForm 信息（版本、能力、接口）？哪些必须保密？
  4. 若 TrueForm 作为独立 SDK/服务提供给第三方，需要哪些合同/notice/审计？
- **影响的工程决策**：TrueForm 产品化；SDK 战略；公开文档；出口。
- **所需书面结论**：L-14（TrueForm 许可/分发/出口/披露框架）。
- **当前 fail-closed 状态**：仅内部研发/合同文档；不产品化；不对外披露实现细节。

### E. 书面结论与治理

#### Q-23 Owner/ARB 批准与 Legal 的效力边界

- **事实**：Owner 已批准多项方向：ADR-MAP-10、ADR-0021 TaperFaces、ADR-MAP-11 STEP 方向、D27 GPL 处理方向等。这些批准均声明不是 Legal 意见、不是供应商授权、不是发布授权。当前 Legal/Release L1–L8 未签。
- **需回答**：
  1. 请确认 Owner/ARB/工程批准不能替代 Legal 书面结论；哪些事项必须由 Legal 单独签字？
  2. 最小签字集是什么（Legal/Release/Security/ARB/Owner）？各自权限边界？
  3. 若 Owner 方向与 Legal 结论冲突，工程应以哪个为准？如何记录例外？
  4. 独立 Legal 的独立性/利益冲突要求？
- **影响的工程决策**：治理；签字门；发布；例外登记。
- **所需书面结论**：L-15（签字集、效力顺序、冲突处理）。
- **当前 fail-closed 状态**：`blocked-license`/`blocked-kernel` 不变；无 release；不宣称 Gate。

#### Q-24 书面意见格式、范围、复审与撤回

- **事实**：当前问题跨 ACIS/GPL/TrueForm/出口/披露；部分结论可能依赖供应商确认。需要可引用的书面结论，而不是口头/聊天/工单。
- **需回答**：
  1. 书面意见应包含哪些要素（事实假设、条款引用、适用范围、部署形态、版本、有效期、保留）？
  2. 结论应按能力/产品/发布/部署形态哪个粒度出具？是否可分级（原则性/专项/发布前）？
  3. 何种变化触发复审（ACIS 升级、TrueForm 版本、部署形态、客户类型、法律变化）？
  4. 结论能否被撤回/限缩？已分发 artifact 如何处理？
- **影响的工程决策**：Legal 工作范围；证据管理；发布门；复审节奏。
- **所需书面结论**：L-15（意见模板/粒度/复审机制）。
- **当前 fail-closed 状态**：所有问题 open；无书面结论；工程保持 fail-closed。

#### Q-25 证据保留、供应商审计与公开披露边界

- **事实**：公开仓仅放高层事实；私有证据在受控区；供应商审计可能需要更多。需平衡透明度、审计与保密。
- **需回答**：
  1. 哪些证据必须保留（许可协议、供应商确认、符号审计、构建/分发记录、GPL source offer）？保留多久？
  2. 独立 Legal/供应商审计的访问条件（NDA/need-to-know/现场/远程）？
  3. 公开仓/公开文档的最大披露范围？是否需要 Legal 预审流程？
  4. 若公开披露后发现违反保密/出口义务，补救流程？
- **影响的工程决策**：证据治理；公开文档；供应商关系；审计。
- **所需书面结论**：L-07/L-15（证据保留/审计/披露规则）。
- **当前 fail-closed 状态**：公开仓脱敏；受控证据区待 Legal 访问安排；无对外发布。

---

## 3. 所需书面结论包（L-01–L-15）

> 以下全部为 **open / 未取得**；不得预填结论、人名或日期。Legal 可按自身模板拆分/合并，但请覆盖对应问题。

| 结论编号 | 覆盖问题 | 需要的出具方 | 最低内容 | 状态 |
|---|---|---|---|---|
| L-01 | Q-01 | 供应商 + Legal | 授权产品/版本/更新范围/部署限制 | open |
| L-02 | Q-02–Q-04 | 供应商 + Legal | 76 符号分类、74 allowed 确认、`api_sheet_thicken`/`api_set_mesh_manager_to_default` 专项结论 | open |
| L-03 | Q-05–Q-07 | 供应商 + Legal | Polyhedra 名称映射、CATIA-CGM 运行时授权、SPAAcisDs 间接调用/分发 | open |
| L-04 | Q-08 | Legal（必要时供应商） | InterOp/STEP/IGES/healing 禁止范围；clean-room/第三方路径条件 | open |
| L-05 | Q-09–Q-10 | Legal + Release | ACIS 再分发/部署形态/notices/SBOM/审计记录 | open |
| L-06 | Q-11 | Legal/出口合规 | ACIS/CATIA-CGM/TrueForm 出口分类与限制 | open |
| L-07 | Q-12、Q-25 | Legal + 供应商 | 公开仓最大披露范围、脱敏规则、证据访问/保留 | open |
| L-08 | Q-13、Q-14、Q-16 | Legal | 内部使用/LAN/SaaS/浏览器/本地 worker 的 convey 结论 | open |
| L-09 | Q-15 | Legal | GPL 合规包、source offer、衍生/聚合边界 | open |
| L-10 | Q-17 | Legal + Release | 当前 `slvs.node` artifact 处置/补救 | open |
| L-11 | Q-18 | Legal | 替换 libslvs 后的遗留义务、绳墨许可要求 | open |
| L-12 | Q-19 | Legal + IP/HR | TrueForm clean-room 证据标准、IP 归属、污染补救 | open |
| L-13 | Q-20 | Legal + 供应商 | SAB reader/writer 的许可/格式/分发结论 | open |
| L-14 | Q-21–Q-22 | Legal + Release | 双后端分发/许可交互、TrueForm 自身许可/出口/披露 | open |
| L-15 | Q-23–Q-25 | Legal + Owner/ARB | 签字集、效力顺序、意见格式、复审/撤回、审计访问 | open |

---

## 4. 结论出来前的工程门禁（不因 Owner 方向而改变）

在 L-01–L-15 中对应结论未取得前，工程保持以下门禁：

1. **ACIS**：只维持现有 Modeler+Polyhedra 已用能力；不新增符号/op/组件；不对外分发；不 on-prem/客户端/SaaS；不把 74 allowed 当作 Legal 确认。
2. **Thicken**：`blocked-license` 不变；public core/editor/web 入口继续 fail-closed；native 运行时握手 X-07 未关闭前，不宣称 native 全入口关闭；不接 IPC/编辑器/Agent。
3. **无标签符号**：`api_set_mesh_manager_to_default` 保持 `needs-review`；不新增调用/暴露；现有间接调用由工程复核并在需要时隔离。
4. **STEP/IGES/healing/InterOp**：`blocked-license` 不变；不接线、不注册、不经 IPC/编辑器可达；不以近似 healing/mesh 冒充精确交换。
5. **libslvs**：`slvs.node` 对外分发 stop-ship 不变；仅单法人内部/受控 LAN；不向客户/合作伙伴/承包商/关联公司交付 artifact；不 on-prem/客户端；不宣称 GPL 合规。
6. **TrueForm**：M0；不接产品写路径；不写 SAB；不做双写/切换/cutover；不作为规避 ACIS/STEP 许可或分发限制的依据。
7. **公开仓**：继续只放脱敏高层事实；不新增私有路径、供应商保密文本、客户数据、native 构建证据；如 Legal 认为现有标识符/计数敏感，按 Q-12/Q-25 立即改版。
8. **Gate**：G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release 不变；本文不构成任何 Gate 通过证据。

---

## 5. 明确不宣称

- 不宣称 ACIS 许可已清、74 个 allowed 已获 Legal/供应商确认、`api_sheet_thicken` 已授权、`api_set_mesh_manager_to_default` 已分类。
- 不宣称 Polyhedra/CATIA-CGM/SPAAcisDs 的名称映射或运行时授权已确认。
- 不宣称 STEP/IGES/healing/InterOp 可用、已获许可或可评估。
- 不宣称含 ACIS 的产物可对外分发、可 on-prem、可客户端交付或可公开下载。
- 不宣称 libslvs GPL 合规、内部使用已获法律豁免、LAN 交付已合规、`slvs.node` artifact 可分发。
- 不宣称 TrueForm 已接入、可切换、可生产、SAB 兼容、双后端一致或可作为许可规避。
- 不宣称 Owner/ARB 批准替代 Legal，或任何口头/聊天/工单意见构成书面 Legal 结论。
- 不宣称 G0/G1/G2/G3、Stage 1、release、商业部署或合规认证有任何变化。

---

## 6. 公开仓引用与脱敏检查

### 6.1 公开仓引用（相对路径）

- `docs/architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`
- `docs/architecture/ADR-MAP-11-interop-and-import-identity-DRAFT.md`
- `docs/architecture/ADR-G0-05-geometry-persistence-trueform.md`
- `docs/architecture/ADR-G0-07-import-export-licensing.md`
- `docs/architecture/ADR-G0-12-market-compliance.md`
- `docs/architecture/ADR-G0-19-supply-chain-sbom-license.md`
- `docs/adr/0021-acis-exposure-expansion.md`
- `docs/architecture/N7-GPL-INTERNAL-USE-POSITION-2026-12.md`
- `docs/architecture/PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`
- `docs/architecture/ARCHITECTURE-SURVIVABILITY-AUDIT-2026-12-06.md`
- `docs/architecture/CROSS-REPO-TARGET-ARCHITECTURE-2026-12-06.md`
- `docs/architecture/EXCEPTIONS.md`
- `docs/parity/KERNEL-BOUNDARIES.md`
- `docs/parity/STATUS-DEFINITIONS.md`
- `docs/DEVELOPMENT-RULES.md`

### 6.2 脱敏检查结果

| 检查项 | 结果 |
|---|---|
| 私有仓/宿主绝对路径 | 未包含；仅公开仓相对路径 |
| 私有源码/头文件内容/代码片段 | 未包含 |
| 供应商许可密钥/价格/合同条款原文 | 未包含 |
| 客户名称/客户数据 | 未包含 |
| native 二进制文件名/哈希/构建日志 | 未包含；仅出现组件标识符 `SPAAcisDs` 与 `BRepCore` |
| 符号逐项明细 | 未包含；仅计数与两个待裁决符号名，逐项明细在受控证据区 |
| 版本/组件名/计数 | 仅高层标识；是否可公开由 L-07 决定 |

### 6.3 仍需外部 Legal 的项（汇总）

截至 2026-12-06，**25 项问题全部仍需独立 Legal 书面回答**，L-01–L-15 均未取得。优先处理建议：

1. **P0（先回答，否则工程无法安全扩张/分发）**：Q-03、Q-04、Q-06、Q-07（符号/运行时分类）；Q-09、Q-11（ACIS 分发/出口）；Q-13、Q-14、Q-15、Q-17（GPL convey/合规包/现有 artifact）；Q-19、Q-20、Q-21（TrueForm clean-room/SAB/双后端）。
2. **P1（与产品化/发布准备并行）**：Q-01、Q-02、Q-05、Q-08、Q-10、Q-12、Q-16、Q-18、Q-22、Q-23、Q-24、Q-25。

本文不替代上述任何一项；在书面结论到达前，工程继续按第 4 节 fail-closed。
