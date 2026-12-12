# C-002 Onshape Assembly 能力追踪矩阵

> 生成：2026-12-11T15:24:46.511Z；来源：`docs/research/onshape-help-analysis/sections/assemblies.md`（46 主题）+ D11 追加能力。
> 机器生成矩阵；**不是**实现/验收证据。任务 ID 对应工作拆分附录 A/B。

## 汇总

| 项 | 数量 |
|---|---:|
| total | 48 |
| covered | 41 |
| gap | 0 |
| excluded | 3 |
| excludedPending | 0 |
| outOfScope | 4 |

## 按 section

| section | total | covered | pending | out-of-scope |
|---|---:|---:|---:|---:|
| 2.1 | 5 | 5 | 0 | 0 |
| 2.2 | 3 | 0 | 0 | 0 |
| 2.3 | 4 | 4 | 0 | 0 |
| 2.4 | 2 | 2 | 0 | 0 |
| 2.5 | 10 | 10 | 0 | 0 |
| 2.6 | 8 | 8 | 0 | 0 |
| 2.7 | 5 | 5 | 0 | 0 |
| 2.8 | 3 | 3 | 0 | 0 |
| 2.9 | 4 | 0 | 0 | 4 |
| 2.10 | 2 | 2 | 0 | 0 |
| D11 | 2 | 2 | 0 | 0 |

## 待 Owner 决策（excluded-pending）

- 无

## 全量矩阵

| ID | section | 能力 | scope | contract | kernel | backend | ui | solver | acceptance | note |
|---|---|---|---|---|---|---|---|---|---|---|
| ASM-STRUCT | 2.1 | Assemblies（Assembly tab/结构/子装配/实例自由度/右键操作） | covered | C-C1 | — | B-C6 | C-C5 | — | 结构/子装配/实例 e2e |  |
| ASM-INSERT | 2.1 | Insert Parts and Assemblies（插入零件/整 PS/子装配/配置/版本） | covered | C-C1 | — | B-C6 | C-C5 | — | 插入/版本/配置 e2e |  |
| ASM-LINK | 2.1 | Linking Documents（跨文档版本链接） | covered | C-C1 | — | B-C6 | C-C5 | — | 链接/版本 pin e2e | 依赖 X-003 Hub API。 |
| ASM-UPDATEREF | 2.1 | Updating References（更新/回退/选择性更新/图钉） | covered | C-C1 | — | B-C6 | C-C5 | — | 引用更新/回退 e2e | 依赖 X-003 Hub API。 |
| ASM-INSTANCES | 2.1 | Instances List（fix/suppress/动态抑制/质心/质量/过滤） | covered | C-C1 | — | B-C6 | C-C5 | — | 实例列表/状态 e2e |  |
| ASM-STD-CONTENT | 2.2 | Standard Content（标准件库/自动选型/插入） | excluded | C-C1 | — | — | — | — | — | D14：排除本期；后续单独立项。 |
| ASM-STD-LIB | 2.2 | Onshape Standard Content Library（ANSI/DIN/ISO/NAS/PEM/SAE） | excluded | C-C1 | — | — | — | — | — | D14：排除本期。 |
| ASM-STD-CUSTOM | 2.2 | Custom Standard Content Libraries（企业/个人自定义库） | excluded | C-C1 | — | — | — | — | — | D14：排除本期。 |
| ASM-BOM | 2.3 | Bill of Materials（Structured/Flattened/子装配行为/聚合） | covered | C-C1 | — | B-C6 | C-C5 | — | BOM e2e |  |
| ASM-BOM-TABLE | 2.3 | Working with the BOM Table（非几何 Items/缺失料号/抑制/排除） | covered | C-C1 | — | B-C6 | C-C5 | — | BOM 表操作 e2e |  |
| ASM-BOM-FORMAT | 2.3 | BOM Table formatting（列/排序/编辑） | covered | C-C1 | — | B-C6 | C-C5 | — | BOM 格式化 e2e |  |
| ASM-BOM-TEMPLATE | 2.3 | BOM Table Templates（保存/应用模板） | covered | C-C1 | — | B-C6 | C-C5 | — | BOM 模板 e2e |  |
| ASM-MATECONN | 2.4 | Mate Connector（显式/隐式/Reorient/Move/Flip） | covered | C-C1 | — | B-C6 | C-C5 | — | MateConnector e2e |  |
| ASM-MATES | 2.4 | Mates（两实例一个 Mate/切换类型/Offset/Limits/Solve/Animate） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate 通用机制 e2e |  |
| ASM-MATE-FASTENED | 2.5 | Fastened Mate（0 DOF + Offset/旋转） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e |  |
| ASM-MATE-REVOLUTE | 2.5 | Revolute Mate（Rz + Limits/Offset） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e |  |
| ASM-MATE-SLIDER | 2.5 | Slider Mate（Tz + Limits/Offset） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e |  |
| ASM-MATE-PLANAR | 2.5 | Planar Mate（Tx/Ty/Rz + Offset） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e | P-14 B-153a/B-153b（Mate 2）。 |
| ASM-MATE-CYLINDRICAL | 2.5 | Cylindrical Mate（Tz/Rz + Limits） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e |  |
| ASM-MATE-PINSLOT | 2.5 | Pin Slot Mate（Rz/Tx + X Limits） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e | P-14 B-153a/B-153b（Mate 2）。 |
| ASM-MATE-BALL | 2.5 | Ball Mate（Rx/Ry/Rz + Limits） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e |  |
| ASM-MATE-PARALLEL | 2.5 | Parallel Mate（Tx/Ty/Tz/Rz + Limits） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e |  |
| ASM-MATE-TANGENT | 2.5 | Tangent Mate（面/边/顶点，tangent propagation） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e | P-14 B-153a/B-153b（Mate 2）。 |
| ASM-MATE-WIDTH | 2.5 | Width Mate（Tab/Width，2 DOF） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Mate e2e | P-14 B-153a/B-153b（Mate 2）。 |
| ASM-TOOL-GROUP | 2.6 | Group（刚性组/原点相对定位） | covered | C-C1 | — | B-C6 | C-C5 | — | Group e2e |  |
| ASM-TOOL-SNAP | 2.6 | Snap Mode（插入/拖动自动建 Mate） | covered | C-C1 | — | B-C6 | C-C5 | — | Snap e2e |  |
| ASM-TOOL-SHOWMATES | 2.6 | Show Mates（显示/编辑配合） | covered | C-C1 | — | B-C6 | C-C5 | — | Show Mates e2e |  |
| ASM-TOOL-REPLICATE | 2.6 | Replicate（按相同几何批量复制+配合） | covered | C-C1 | — | B-C6 | C-C5 | — | Replicate e2e |  |
| ASM-TOOL-REPLACE | 2.6 | Replace Instance（替换实例/保留配合） | covered | C-C1 | — | B-C6 | C-C5 | — | Replace e2e |  |
| ASM-TOOL-LINPAT | 2.6 | Assembly Linear Pattern | covered | C-C1 | — | B-C6 | C-C5 | — | 线性阵列 e2e |  |
| ASM-TOOL-CIRPAT | 2.6 | Assembly Circular Pattern | covered | C-C1 | — | B-C6 | C-C5 | — | 圆周阵列 e2e |  |
| ASM-TOOL-MIRROR | 2.6 | Assembly Mirror（Transform/Derived） | covered | C-C1 | — | B-C6 | C-C5 | — | 镜像 e2e |  |
| ASM-RELATIONS | 2.7 | Relations（Gear/Rack and Pinion/Screw/Linear） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Relations e2e |  |
| ASM-REL-GEAR | 2.7 | Gear Relation（角速度比/Reverse） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Relation e2e |  |
| ASM-REL-RACK | 2.7 | Rack and Pinion Relation | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Relation e2e |  |
| ASM-REL-SCREW | 2.7 | Screw Relation（同 Cylindrical Mate 内） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Relation e2e |  |
| ASM-REL-LINEAR | 2.7 | Linear Relation（两个线性自由度按比例联动） | covered | C-C1 | — | B-C6 | C-C5 | N-C6 | Relation e2e | P-14 B-154a/B-154b（Relations）。 |
| ASM-STATE-NAMED | 2.8 | Named Positions（DOF 值+绝对变换命名存栈） | covered | C-C1 | — | B-C6 | C-C5 | — | Named Position e2e |  |
| ASM-STATE-DISPLAY | 2.8 | Display States（隐藏/可见状态具名保存） | covered | C-C1 | — | B-C6 | C-C5 | — | Display State e2e |  |
| ASM-CONTEXT-PS | 2.8 | Create Part Studio in Context（在装配上下文中建 PS） | covered | C-C1 | — | B-C10 | C-C8 | — | 在上下文 e2e |  |
| ASM-SIM | 2.9 | Simulation（线性静力 FEA） | out-of-scope | C-C1 | — | — | — | — | — | D2 Out：仿真/运动学。 |
| ASM-SIM-MODAL | 2.9 | Modal Simulation | out-of-scope | C-C1 | — | — | — | — | — | D2 Out。 |
| ASM-SIM-ASYNC | 2.9 | Asynchronous Simulation | out-of-scope | C-C1 | — | — | — | — | — | D2 Out。 |
| ASM-SIM-RIGID | 2.9 | Rigid Body | out-of-scope | C-C1 | — | — | — | — | — | D2 Out。 |
| ASM-EXPLODE | 2.10 | Exploded Views（爆炸视图） | covered | C-C1 | — | B-C6 | C-C5 | — | 爆炸视图 e2e |  |
| ASM-VARTABLE | 2.10 | Assembly Variable Table（装配变量表） | covered | C-C1 | — | B-C10 | C-C8 | — | 装配变量 e2e |  |
| ASM-CONFIG | D11 | Assembly Configurations（装配配置） | covered | C-C1 | — | B-C10 | C-C8 | — | 装配配置 e2e |  |
| ASM-INTERFERENCE | D11 | Interference/Clearance（干涉/间隙） | covered | C-C1 | N-C4 | B-C6 | C-C5 | — | 干涉/间隙 e2e |  |
