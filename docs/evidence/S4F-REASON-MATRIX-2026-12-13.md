# S4F output 读取原因矩阵证据（2026-12-13）

> **状态：test-only reason matrix 完成；私有配对提交 `d130e8a`。不是 S4F 完成、
> 不是 artifact-mode/发布/QA 证据、不是能力 `supported/full`。**

## 1. 覆盖

在 `FeatureRpcImpl.sketchV2Output.test.ts` 通过真实 `getSketchV2Output` +
StandaloneDb 覆盖：

| reason | 触发 |
|---|---|
| `unsupported-version` | record/producer/extractor 三个版本字段分别篡改 |
| `scope-mismatch` | record/output scope 改为另一完整 pin，并重算 hash/mirror，仅 head scope 不同 |
| `solve-mismatch` | record `solvedHash` 与 embedded validity 不一致 |
| `not-solved` | solveEnvelope `failed` / `overConstrained` |
| `invalid-envelope` | pretty-print JSON、重复 key、payload hash 不匹配、mirror 列漂移 |
| legacy stub | 1.0.4 形状无 envelope 行，不提升、不改写 aspect |
| `not-v2` | 未迁移 legacy 行 |
| `ambiguous` | 既有 read-surface double（BIS 唯一 aspect 禁止真实重复） |

已有 `missing`、`under-constrained`、`stale-revision`、`stale-design-hash`、
`output-ineligible`、positive/ready 用例保持不变。

## 2. 断言纪律

- 每个新 tamper：稳定 reason、无 `output` key、严格 read envelope 仍合法、
  `.bim` 文件 SHA256 前后一致（零写）。
- 不 mock reason 映射；真实 envelope/consume/RPC 路径。
- legacy stub 断言 aspect id/数量不变，未发生静默提升/重写。
- 无 schema/migration/native/record 形状或生产逻辑变更。

## 3. 验证

- `FeatureRpcImpl.sketchV2Output.test.ts`：**19/19 PASS**（原 12 + 7 新增）。
- 输出/record/gate/consume 相关：**86/86**（6 files）。
- 相关 sketch RPC：**118/118**（6 files）。
- 其余 SketchV2 迁移/消费套件：**134/134**（5 files）。
- `tsc --noEmit`、eslint 通过。

## 4. 仍未完成

1. `not-authorized`/`format-unavailable`/`internal` 等非矩阵原因未在本文件覆盖。
2. `consumeSketchOutput` 的 not-solved 分支在存储 envelope 校验后被先行拦截，
   属 defense-in-depth；record 单元测试已覆盖。
3. artifact-mode 真栈复跑、`outputState` failed/disabled 真栈断言、release
   manifest/provenance/SBOM/签名、独立 QA 仍未完成。
4. S4F-05/08/11 不因本文件完成；S4F 仍 BLOCKED。

## 5. 不宣称

- 不宣称 S4F 完成、release/QA/artifact-mode 通过、能力 `full`。
- 不包含私有源码、私有路径、token 或 native 构建证据。
