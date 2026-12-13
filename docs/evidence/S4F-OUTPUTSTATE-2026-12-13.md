# S4F `outputState` additive receipt 证据（2026-12-13）

> **状态：shared 1.93 + 私有配对 backend + web 消费已实现；E3 产品路径观测到
> produced receipt；failed/disabled/旧客户端省略有单元证据。不是完整 S4F，
> 不是 artifact-mode/release/QA，不是能力 `supported/full`。**

## 1. 契约与版本

- `LubanFeatureRpcInterface` **1.92.0 → 1.93.0**（`96e0cff128`）。
- `SketchOutputStateV1` 为严格判别联合：
  - `produced`：正 `outputRevision` + boolean `outputEligible`；
  - `failed`：`output-schema-unavailable|output-solver-unavailable|output-base-stale|output-generation-failed`；
  - `disabled`：`output-disabled`。
- 仅 `SketchEditSuccessV2`/`CreateSketchV2SuccessV1` 可选携带；失败 DTO 不可携带。
- 旧 1.92 payload 仍可由新解析器接受；旧客户端收到省略字段的 1.93 后端成功形状。
- CCB：`CCB-20261213-001`（Owner 2026-12-13 授权实现；独立 CCB/ARB 会签未完成）。
- bundle/OpenAPI 已从 clean commit 重新生成（`7ce849d9`）。

## 2. 私有配对 backend

- 分支 `feat/backend-s4f-outputstate-193`，提交 `e38f77d`。
- 设计先提交、output 第二内部事务；output 失败/异常不影响已提交设计；
  replay 不重跑 output，也不伪造 receipt。
- 客户端版本门：已知 <1.93 省略 `outputState`；未知/不可解析或 >=1.93 输出。
- 映射只暴露五个 `output-*` reason；内部 producer code 仅留在 featureDiag/observer。
- 成功 DTO 自校验；observer 抛错被隔离，不改变 receipt。
- 验证：targeted 108 tests；`tsc --noEmit`/eslint 通过。全量私有套件仍有
  native sweep/fillet 环境失败，与本切片无关。

## 3. Web

- 提交 `046a1d87`：edit/create 成功 outcome 携带可选 receipt；失败不携带；
  `failed`/`disabled`/`produced && !outputEligible` 走非阻塞 Warning；设计 head/
  idMap/pins 不回滚；UI 不显示 raw `output-*` code。
- 验证：targeted 139 tests、web 全量 215 files/4588 tests、`tsc`/eslint 通过。

## 4. 真栈观测

- 产品 E3（output enforce）在 seed 与 Transform 编辑后观测到：
  - seed：`{state:"produced", outputRevision:1, outputEligible:true}`；
  - Transform 编辑：`{state:"produced", outputRevision:2, outputEligible:true}`。
- 证据：`%TEMP%\sketch-v2-s4b-e3-20261213-173944`；摘要见
  `S4B-PRODUCT-E3-2026-12-13.md`。
- 环境：release 栈代理 + **operator 声明的**配对 1.93 source-mode MS；非 artifact-mode/隔离栈/QA。

## 5. 候选产物与 artifact-layout 复跑

- 1.93 候选 `dist-out/modeling-server-win-x64-s4f-outputstate-193-candidate.tgz`
  （clean private branch；public/private provenance 分离）。
- 1.94 候选 `dist-out/modeling-server-win-x64-s4c-entityclass-194-candidate.tgz`
  （SHA256 `204f07d8e7a322feace3d719a696ad9fabd5accb01ccc30edf10716f16ffc20d`；
  shared/backend 均 1.94.0）。
- 1.94 candidate 经 `fetch-backend.ps1 -LocalArtifact` 安装并从 artifact
  `dist/main.js` 启动，S4b E2（output off）**2 passed/1.3m（JSON 77.3s）**、
  E3（output ON）**2 passed/38.9s**；E3 观测 outputState produced rev1/rev2。
  证据：`%TEMP%\sketch-v2-s4b-product-e2e-20261213-184254`、
  `%TEMP%\sketch-v2-s4b-e3-20261213-184459`。
- 仍是**本地 candidate artifact-layout、非发布、非隔离 compose/fresh DB、非独立
  QA**；**未 tag/未发布、未生成 release manifest/SBOM/签名/attestation。**

## 6. 未完成

1. 真栈 `failed`/`disabled`（output off）receipt 断言；当前 E2 为 output off 但
   未断言 receipt，E3 只观测 produced。
2. tampered/ambiguous/invalid-envelope/unsupported-version/scope-mismatch/
   solve-mismatch/not-solved/output-ineligible 的完整负例矩阵（私有 fixture/
   StandaloneDb 仍缺部分运行时证据）。
3. artifact-mode E2/E3、release manifest/provenance/SBOM/签名、独立 QA。
4. 产品 ON profile stale-revision/ready-redo 与 output undo group 的完整证据。

## 7. 不宣称

- 不宣称 S4F 完成、S4F-06 完整、artifact-mode/发布/QA 通过或能力 `full`。
- 不包含私有源码、路径、token、native 构建证据或客户数据。
