# S4e 工作拆解（仅排期，不实现；2026-12-13）

> **状态：WBS/排期文档。Owner 2026-12-13 明确 S4e“属于新功能，只排工作先不做”。**
> 本文件不实现代码、不改接口、不接入口、不做许可结论，不是 E2/E3 证据，
> 不宣称能力 `supported/full`。DWG/ODA 与字体/文本在许可签字前保持 fail-closed。

## 1. 范围分类

| 范围 | 现状 | 处置 |
|---|---|---|
| DXF ASCII 导入 | 仓内 MIT parser 与旧 v1 路径已存在；当前 v2 命令禁用，能力 `gated/partial` | 新功能重新立项；复用 parser 逻辑，不复用旧 `updateSketch` 接线 |
| DXF 导出 | 未实现 | 新功能；依赖 S4f 有效输出 pin 与 DXF 导出许可/范围 |
| DWG/ODA | 未实现 | blocked-license；需 ODA/RealDWG 或等效供应商协议与再分发批准 |
| 字体/文本 | shared 有 text 只读契约；无字体解析/字形 provider/文本工具 | blocked-license/security；需字体许可登记、ADR、provider 选择 |
| 图像 | shared 有 image 只读契约；无导入/存储/渲染 | 产品未决；需 artifact/ACL/安全与产品决策 |
| 工程图 DXF/DWG/DWT/PDF、STEP/IGES、STL、CSV | 独立域 | 不属于 S4e，另行 ADR/AIRR/许可 |

## 2. 工作包

| ID | 工作包 | 前置 | 验收/门 |
|---|---|---|---|
| S4E-00 | 治理与立项：登记 text/image/font 新任务 ID，写逐包 AIRR，取得 Owner 实现授权 | Owner 指令 | AIRR/任务 ID/授权记录 |
| S4E-01 | Legal/ARB 范围闭环：DXF 导入/导出范围、DWG/ODA、字体/文本、图像、语料权利 | 无（长周期） | 签署意见、license register、SBOM/notice 计划 |
| S4E-02 | ADR/契约冻结：ADR-MAP-11、text provider ADR、图像/import 身份、shared/CCB/版本 | S4E-00/01 | ADR/CCB/freeze |
| S4E-03 | Job plane 与 artifact 基础：ImportExportJob、对象存储、ACL、配额/取消/审计 | S4E-02 | 合同/状态机/E2 |
| S4E-04 | DXF 导入 v2：单位/原点/来源、单事务 undo、stable ID/provenance、失败零写 | S4E-01/02/03 | E1/E2/E3 + IO-002 |
| S4E-05 | DXF 导出：pin 有效输出 revision、确定性 round-trip、stale/head/faulted 负例 | S4E-04 + S4f | E2/E3 |
| S4E-06 | 图像：上传/存储/库/ACL/渲染/placement，保持 profile-ineligible | S4E-01/02/03 | E2/E3 + 安全 |
| S4E-07 | 文本/字体 provider：fontId/hash/face、parser/shaper、CJK、worker、许可 | S4E-01/02 + Legal | ADR/Legal/Security/E2/E3/SK-C20 |
| S4E-08 | DWG/ODA：供应商协议、SDK、语料、安全、fail-closed | S4E-01 + 采购 | Legal + E2/E3 |
| S4E-09 | 语料/安全/E2/E3/发布证据/SBOM | 全部 | 独立 QA + release |

## 3. 顺序与关键路径

1. S4E-00/01/02 立即并行启动；Legal/供应商是长周期关键路径。
2. S4E-03 在契约决定后启动；AG1 导入身份与 S4d imported-derivation 边界先行。
3. 首个工程候选是 DXF 导入 v2（parser 已存在），但仍需目标 job/identity 路径。
4. DXF 导出依赖 S4f 有效输出；不得从 head/屏幕投影导出。
5. 图像可独立推进；文本/字体是最大合规与工程量；DWG 在许可后实现。
6. 未签许可的格式在 UI/服务/native 全部 fail-closed，不接假入口。

## 4. 粗量级（非承诺）

- DXF 导入+导出：约 8–16 EW（在 job/identity 基础上）
- 图像：约 4–8 EW
- 文本/字体：约 12–24 EW
- DWG/ODA：约 8–16 EW（许可后再计）
- 合计约 40–80 EW（±50%），不含 Legal/采购日历时间。

## 5. 不宣称

- 本文件不实现 S4e、不改变 S4e `BLOCKED` 状态、不宣称任何格式可用。
- 不包含私有源码、供应商 SDK、密钥、客户数据或未授权语料。
