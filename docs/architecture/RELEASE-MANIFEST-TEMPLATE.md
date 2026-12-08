# Release manifest 模板（**不是发布证据**）

> **本文件是模板，不是 release evidence。**
>
> - **不要**把本文件复制/改名为仓根 `release-manifest.json`；其中的占位值不是
>   真实 digest、commit 或文件哈希，`verify`/`verify-files`/release hygiene 会
>   失败。
> - **不要**用占位值“让发布门变绿”。release 模式必须在真实镜像 digest、
>   SBOM、签名/attestation、native provenance 与产物文件字节齐备前**持续失败**。
> - **禁止伪造** SBOM、签名、attestation、provenance 或任何会被门禁当作
>   evidence 消费的文件。本仓只提供结构、命令与缺口登记；证据由发布环境生成。
> - 本模板不改变任何 Gate 结论：G0 仍 NO-GO、G1 仍 0/15；当前不存在发布清单，
>   也不存在发布就绪结论。

- 权威 schema：`docs/architecture/release-manifest.schema.json`
- 构建/校验器：`scripts/release-manifest.mjs`
- 发布门：`scripts/release-gate.ps1`（第 0 步 release hygiene、第 5 步 manifest、
  第 5b 步镜像解析、第 6 步 verify-stack）
- Profile/compose：`deploy/release/release-profile.json` + `docker-compose.release.yml`
- 操作真源：`docs/RELEASE-CHECKLIST.md`、`docs/operations/RELEASE-MANIFEST.md`
- 当前缺口清单：`docs/architecture/P1-STATUS-2026-11-25.md` §3

---

## 1. 字段清单（schema 必填 vs 发布策略必填）

| 字段 | schema | 发布策略 | 规则 |
|---|---|---|---|
| `schemaVersion` | 必填 | 必填 | 固定 `1`（构建时缺省为 1） |
| `tag` | 必填 | 必填 | 不可变发布 tag（如 `backend-YYYYMMDD`）；拒绝 `latest`；`[A-Za-z0-9][A-Za-z0-9._-]*` |
| `sourceCommit` | 必填 | 必填 | 40-hex（SHA-1）或 64-hex（SHA-256）git commit；构建时转小写 |
| `builtAt` | 必填 | 必填 | 带时区的 ISO-8601 时间（构建时可缺省为当前时间） |
| `contractVersion` | 必填 | 必填 | `LubanFeatureRpcInterface.interfaceVersion`，`MAJOR.MINOR.PATCH`；版本以 shared 源码为准（2026-11-25 时为 `1.85.0`，仅为日期化示例） |
| `images[]` | 必填（≥1） | 必填 | `{name, digest}`；`name` 不含 tag/digest 后缀、不得含空白或 `@`、不得 `:latest`、名称唯一；`digest` 为 `sha256:<64 hex>` |
| `nativeProvenance` | 可选 | **必填**（`--require-native-provenance`） | `{path, sha256}`；指向产物内脱敏 `provenance.public.json`（或经批准的回退 provenance）；`verify-files` 重算文件字节 |
| `artifacts[]` | 可选 | 建议必填（release 模式无 artifacts 会给 warning） | `{path, sha256}`；发布产物（backend tgz / deploy bundle）实际文件与哈希 |
| `evidence[]` | 可选 | **必填**（`--require-release-evidence`） | `{kind, path, sha256}`；见 §2 |
| `sbomDigest` | 可选 | 不满足发布策略 | 旧版单值字段，只校验格式；无法重算字节，**不能替代** `evidence[]` 的 `kind: "sbom"` |

Release 模式还要求：

- `sourceCommit` 与当前 git HEAD（或 `--expected-source-commit`）一致；
- `tag` 与精确 git tag（或 `--expected-tag`）一致，且与 `dist-backend` 最新的
  `modeling-server-win-x64-<tag>.tgz` 一致；
- `contractVersion` 与公开源 `LubanFeatureRpcInterface.interfaceVersion`
  （或 `--expected-contract-version`）一致；
- release profile 的每个镜像变量都能从 `images[]` 解析到 digest
  （`scripts/render-release-images.mjs --check`）。

## 2. Release evidence 类别

`evidence[].kind` 只能是以下四类；发布策略要求**至少一个 `sbom`、至少一个
`signature` 或 `attestation`、至少一个 `provenance`**：

| kind | 含义 | 本仓门禁能证明 | 本仓门禁**不能**证明 |
|---|---|---|---|
| `sbom` | 镜像/产物 SBOM 文件 | 文件存在、路径在仓内、SHA-256 与声明一致 | SBOM 格式合法、内容完整、与实际镜像的语义绑定 |
| `signature` | 镜像/产物签名 bundle | 同上 | 签名有效、签名身份、证书链、镜像 digest 绑定 |
| `attestation` | 签名 attestation（如 provenance attestation） | 同上 | 签名有效、builder 身份、subject digest 绑定 |
| `provenance` | 构建 provenance / SLSA 声明 | 同上 | 声明真实、签名身份、与产物 digest 的语义绑定 |

说明：`verify-files` 只读取本地文件并重算 SHA-256。镜像 registry digest、
OCI label 对账、SBOM 生成/签名/验签、证书身份与 KMS/HSM 托管均属发布环境
职责，不能由本仓脚本或本文档代替。

## 3. JSON 骨架（占位值，**不可直接使用**）

以下 JSON 只演示字段形状。`sourceCommit`、`digest`、`sha256` 等占位符故意不
满足 schema；`evidence[]` 路径也只是示例，不对应任何真实文件。真实发布必须
用构建/registry 输出逐项替换，并让 `verify-files` 重算字节。

```json
{
  "schemaVersion": 1,
  "tag": "backend-YYYYMMDD",
  "sourceCommit": "<40-hex or 64-hex git commit>",
  "builtAt": "YYYY-MM-DDTHH:MM:SS.sssZ",
  "contractVersion": "MAJOR.MINOR.PATCH",
  "images": [
    {
      "name": "docker.io/library/postgres",
      "digest": "sha256:<64 lowercase hex>"
    },
    {
      "name": "docker.io/library/redis",
      "digest": "sha256:<64 lowercase hex>"
    },
    {
      "name": "mcr.microsoft.com/azure-storage/azurite",
      "digest": "sha256:<64 lowercase hex>"
    },
    {
      "name": "ghcr.io/chenjinxian/imodelhub-public",
      "digest": "sha256:<64 lowercase hex>"
    },
    {
      "name": "ghcr.io/chenjinxian/luban-webhook-agent-public",
      "digest": "sha256:<64 lowercase hex>"
    },
    {
      "name": "ghcr.io/chenjinxian/luban-bff-public",
      "digest": "sha256:<64 lowercase hex>"
    },
    {
      "name": "ghcr.io/chenjinxian/luban-web-public",
      "digest": "sha256:<64 lowercase hex>"
    },
    {
      "name": "docker.io/library/nginx",
      "digest": "sha256:<64 lowercase hex>"
    }
  ],
  "nativeProvenance": {
    "path": "dist-backend/modeling-server/provenance.public.json",
    "sha256": "sha256:<64 lowercase hex>"
  },
  "artifacts": [
    {
      "path": "dist-backend/modeling-server-win-x64-<tag>.tgz",
      "sha256": "sha256:<64 lowercase hex>"
    }
  ],
  "evidence": [
    {
      "kind": "sbom",
      "path": "<release-evidence>/sbom/<image>.spdx.json",
      "sha256": "sha256:<64 lowercase hex>"
    },
    {
      "kind": "signature",
      "path": "<release-evidence>/sig/<image>.sig",
      "sha256": "sha256:<64 lowercase hex>"
    },
    {
      "kind": "attestation",
      "path": "<release-evidence>/att/<image>.intoto.jsonl",
      "sha256": "sha256:<64 lowercase hex>"
    },
    {
      "kind": "provenance",
      "path": "<release-evidence>/prov/<tag>.provenance.json",
      "sha256": "sha256:<64 lowercase hex>"
    }
  ]
}
```

镜像集合必须覆盖 `deploy/release/release-profile.json` 的全部 8 个
`RELEASE_*_IMAGE`；漏一个即 `render-release-images.mjs --check` 失败，release
hygiene 也会报 `image-missing-digest`。`images[]` 的 digest 必须是 registry
侧 digest（push 后的 manifest digest），不是本地 `docker inspect` 的自报值。

## 4. 生成命令（真实发布环境）

从 JSON 输入文件构建（输入键与 manifest 相同，`schemaVersion`/`builtAt` 可省略）：

```bash
node scripts/release-manifest.mjs build \
  --input <release-input.json> \
  --out release-manifest.json
```

或全部用 CLI 参数（`--artifact`/`--evidence` 会读取**实际文件字节**计算
SHA-256，不接受调用方声明的 digest）：

```bash
node scripts/release-manifest.mjs build \
  --tag <tag> \
  --source-commit <40-or-64-hex> \
  --contract-version <x.y.z> \
  --image docker.io/library/postgres=sha256:<64-hex> \
  --image docker.io/library/redis=sha256:<64-hex> \
  --image mcr.microsoft.com/azure-storage/azurite=sha256:<64-hex> \
  --image ghcr.io/chenjinxian/imodelhub-public=sha256:<64-hex> \
  --image ghcr.io/chenjinxian/luban-webhook-agent-public=sha256:<64-hex> \
  --image ghcr.io/chenjinxian/luban-bff-public=sha256:<64-hex> \
  --image ghcr.io/chenjinxian/luban-web-public=sha256:<64-hex> \
  --image docker.io/library/nginx=sha256:<64-hex> \
  --native-provenance dist-backend/modeling-server/provenance.public.json \
  --native-provenance-sha256 sha256:<64-hex> \
  --artifact <backend-tgz-or-deploy-bundle> \
  --evidence sbom=<sbom-file> \
  --evidence signature=<signature-bundle> \
  --evidence attestation=<attestation-file> \
  --evidence provenance=<provenance-file> \
  --out release-manifest.json
```

注意：

- `--native-provenance` 与 `--native-provenance-sha256` 必须成对提供；声明值由
  发布方从 provenance 生成记录取得，随后由 `verify-files` 核对实际字节。
- 同一 `tag` 必须已打在该 release commit 上（发布门默认用 git HEAD/精确 tag
  对账）；`tag` 还必须与 `dist-backend` 里最新的产物 tgz tag 一致。
- 生成清单本身不是发布；清单必须连同产物与 evidence 一起归档为 Release 资产。

## 5. 校验命令（缺一不可）

```bash
# 1) 结构 + 发布策略（native provenance + 文件型 release evidence）
# contractVersion 取 shared 源码的 LubanFeatureRpcInterface.interfaceVersion
# （2026-11-25 时为 1.85.0；仅为日期化示例，不是固定值）
node scripts/release-manifest.mjs verify \
  --file release-manifest.json \
  --expected-source-commit <40-or-64-hex> \
  --expected-contract-version "<x.y.z from LubanFeatureRpcInterface.interfaceVersion>" \
  --require-native-provenance \
  --require-release-evidence

# 2) 逐文件重算 SHA-256（nativeProvenance / artifacts[] / evidence[]）
node scripts/release-manifest.mjs verify-files \
  --file release-manifest.json \
  --root . \
  --require-native-provenance \
  --require-release-evidence

# 3) release profile 镜像解析（每个 RELEASE_*_IMAGE -> <name>@sha256:<digest>）
node scripts/render-release-images.mjs \
  --manifest release-manifest.json \
  --check

# 4) release hygiene（release 模式忽略全部本地 waiver）
node scripts/check-release-hygiene.mjs --mode release \
  --manifest release-manifest.json \
  --expected-source-commit <40-or-64-hex> \
  --expected-tag <tag>

# 5) 完整发布门（可选但发布口径要求）
powershell -File scripts/release-gate.ps1 \
  -ManifestPath release-manifest.json \
  -VerifyManifestFiles \
  -ExpectedSourceCommit <40-or-64-hex> \
  -ExpectedTag <tag>

# 6) 运行时契约对账（MS 已启动时；只发一次无鉴权 GET /rpc/metadata）
node scripts/release-manifest.mjs verify-runtime \
  --file release-manifest.json \
  --base-url http://localhost:5401
```

`verify-files` 在没有 `nativeProvenance`、`artifacts[]`、`evidence[]` 任一文件
条目时退出 `1`，拒绝“空校验假绿”。`verify-runtime` 失败退出码区分 `1`
（清单/元数据不一致）与 `2`（用法/网络错误）。

## 6. 为什么 release 模式现在必须失败

截至 2026-11-25，本仓**没有**真实的 `release-manifest.json`，也没有 SBOM、
签名/attestation、native provenance 的发布记录：

```text
[FAIL] manifest.release release-manifest.json release gate requires release-manifest.json (with native provenance)
result: FAIL errors=1 warnings=0 waived=0 skipped=2
```

这是预期的、可解释的发布门失败，不是脚本崩溃。把本模板改名或填写占位值
只会得到 schema/文件字节错误，不能通过发布门；本地 waiver 在 release 模式
也不生效。逐项退出条件见
`docs/architecture/P1-STATUS-2026-11-25.md` §3 的缺口清单。

## 7. 相关边界

- 本模板不替代 `scripts/release-gate.ps1`、`scripts/verify-stack.ps1` 或发布
  检查清单；三者分别覆盖静态门、运行时栈验收与人工发布审批。
- 私有后端构建与镜像 push 在私有仓/发布环境完成；公开仓只消费产物与
  registry digest，不写私有源码、密钥、native 构建证据或宿主路径。
- 任何 SBOM/签名/attestation 的生成、签名身份、KMS/HSM 托管、轮换与吊销，
  以 `docs/RELEASE-CHECKLIST.md` §0.2 的人类决策与
  `ADR-G0-19-supply-chain-sbom-license.md`（Proposed，未签字）为准；未决策前
  不得自签或伪造。
