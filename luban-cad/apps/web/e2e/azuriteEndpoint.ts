/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * e2e baseline 上传的 Azurite endpoint 解析（fail closed）。
 *
 * Hub 签发的 presigned URL 以容器网络 host 签发（如 azurite:10000），宿主 e2e
 * 不可直达。旧实现把 scheme/host 无条件改写到 `127.0.0.1:10500`——默认本地栈
 * 成立，但隔离栈的 Azurite 发布在其它端口；隔离 full-e2e 若漏配会把 baseline
 * 写进默认（live）Azurite。现在目标 origin 由 E2E_AZURITE_ENDPOINT 显式提供：
 *
 * - 默认本地栈 base URL（`localhost:5400/5401/5402/5300`）未设置时沿用
 *   `http://127.0.0.1:10500`；
 * - 任一 base URL（Hub/MS/WA/Playwright）指向非默认端点且 E2E_AZURITE_ENDPOINT
 *   未显式设置时，在任何上传之前抛错（不允许静默回落到 live Azurite）。
 *
 * 改写只替换 presigned URL 的 scheme/host/port；path/query 原样保留（SAS 签名
 * 不覆盖 hostname，见 docs/operations/COLD-OPEN-BENCHMARK.md）。
 */

/** 默认本地栈 Hub；与 e2e/helpers.ts 的 HUB_BASE 缺省值一致。 */
export const DEFAULT_E2E_HUB_URL = 'http://localhost:5400';
/** 默认本地栈 Azurite blob 宿主发布口；与根 compose `127.0.0.1:10500:10000` 一致。 */
export const DEFAULT_E2E_AZURITE_ENDPOINT = 'http://127.0.0.1:10500';

/**
 * 任何指向外部/隔离栈的 base URL 都必须伴随显式 E2E_AZURITE_ENDPOINT。
 * 只检查 Hub 不够：只设 PLAYWRIGHT_BASE_URL（或 MS/WA）而漏设 E2E_HUB_URL
 * 时，认证刷新仍会打到外部 Hub，baseline 却会回落到 live Azurite。
 */
const EXTERNAL_E2E_BASES: ReadonlyArray<readonly [string, string]> = [
  ['E2E_HUB_URL', DEFAULT_E2E_HUB_URL],
  ['E2E_MS_URL', 'http://localhost:5401'],
  ['E2E_WA_URL', 'http://localhost:5402'],
  ['PLAYWRIGHT_BASE_URL', 'http://localhost:5300'],
];

/**
 * 解析所需的进程环境（测试可传纯对象，不读真实 env）。
 * 用索引签名而非封闭可选属性接口：`NodeJS.ProcessEnv` 没有显式声明的键，
 * 与封闭弱类型接口无公共属性，`process.env` 直接传参会触发 TS2559。
 */
export type AzuriteEndpointEnv = Readonly<Record<string, string | undefined>>;

function describeValue(raw: string): string {
  return JSON.stringify(raw);
}

/**
 * E2E_AZURITE_ENDPOINT 只接受 origin（`http(s)://host[:port]`）：
 * - 必须是绝对 URL，拒绝空串/拼写错误/非法端口；
 * - 允许 http/https（Azurite 本身为 http；隔离栈可能前置 https 代理）；
 * - 不得带凭据、路径、查询或片段——路径/查询必须由 Hub 签发的 URL 决定，
 *   否则「只改写 scheme/host/port」无法成立。
 */
function parseAzuriteEndpoint(raw: string): URL {
  const value = raw.trim();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      `E2E_AZURITE_ENDPOINT 不是合法 URL：${describeValue(raw)}；` +
        `期望 origin 形如 ${DEFAULT_E2E_AZURITE_ENDPOINT}`,
    );
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    // 不回显原值：畸形 URL 可能带凭据，错误会进 CI 日志。
    throw new Error(`E2E_AZURITE_ENDPOINT 仅支持 http/https（实际 ${url.protocol}）`);
  }
  if (url.username !== '' || url.password !== '') {
    throw new Error('E2E_AZURITE_ENDPOINT 不得包含凭据（原值不打印）');
  }
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') {
    throw new Error(
      `E2E_AZURITE_ENDPOINT 只接受 origin（scheme://host[:port]），` +
        `不得包含路径/查询/片段（实得 origin ${url.origin}）`,
    );
  }
  return url;
}

/**
 * 某个 base URL 是否等价于对应的默认本地栈端点。未设置=默认；显式设置但为
 * 空/畸形/带路径/端口不同（含 127.0.0.1 与 localhost 的差异）一律按非默认
 * 处理——宁可要求显式 endpoint，也不静默回落到 live Azurite。
 */
function isDefaultExternalBase(rawBaseUrl: string, defaultBaseUrl: string): boolean {
  const value = rawBaseUrl.trim();
  if (value === '') return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const fallback = new URL(defaultBaseUrl);
  return (
    url.origin === fallback.origin &&
    url.pathname === '/' &&
    url.search === '' &&
    url.hash === ''
  );
}

/**
 * 解析 baseline presigned PUT 的目标 Azurite origin。
 *
 * 显式 E2E_AZURITE_ENDPOINT 优先（任意 base URL）；未设置时只允许全部 e2e
 * base URL 为默认本地栈，任意外部 base 直接抛错——调用点必须在任何 Hub 写
 * 操作/上传之前执行本函数。
 */
export function resolveAzuriteEndpoint(env: AzuriteEndpointEnv = process.env): URL {
  const rawEndpoint = env.E2E_AZURITE_ENDPOINT;
  if (rawEndpoint !== undefined) return parseAzuriteEndpoint(rawEndpoint);

  const nonDefault = EXTERNAL_E2E_BASES.find(
    ([key, defaultValue]) =>
      env[key] !== undefined && !isDefaultExternalBase(env[key!] ?? '', defaultValue),
  );
  if (nonDefault) {
    const [key, defaultValue] = nonDefault;
    throw new Error(
      `${key}=${describeValue(env[key] ?? '')} 不是默认本地端点 ` +
        `${defaultValue}，且未显式设置 E2E_AZURITE_ENDPOINT。` +
        `拒绝上传 baseline：否则会写进默认/可能为 live 的 Azurite ` +
        `${DEFAULT_E2E_AZURITE_ENDPOINT}。请把 E2E_AZURITE_ENDPOINT 设为隔离栈 ` +
        '自己的 Azurite origin（如 http://127.0.0.1:11500 或 http://127.0.0.1:20500）。',
    );
  }
  return new URL(DEFAULT_E2E_AZURITE_ENDPOINT);
}

/**
 * 把 Hub 签发的 presigned URL 改写到目标 Azurite origin：只替换
 * scheme/host/port，path/query（含 SAS 参数）保持逐字不变。
 */
export function rewritePresignedUrl(presignedUrl: string, endpoint: URL): string {
  let parsed: URL;
  try {
    parsed = new URL(presignedUrl);
  } catch {
    throw new Error(`Hub 返回的 baseline uploadUrl 不是合法 URL：${describeValue(presignedUrl)}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Hub 返回的 baseline uploadUrl 仅支持 http/https：${describeValue(presignedUrl)}`,
    );
  }
  parsed.protocol = endpoint.protocol;
  parsed.host = endpoint.host;
  return parsed.toString();
}

/**
 * 解析 + 改写的组合入口：先校验 endpoint（fail closed），再改写 Hub 签发的
 * presigned URL。seed 在函数入口单独调用 resolveAzuriteEndpoint() 做早期
 * 失败检查，实际改写走 rewritePresignedUrl()；本组合入口供一次完成的调用方/测试。
 */
export function resolveBaselineUploadUrl(
  presignedUrl: string,
  env: AzuriteEndpointEnv = process.env,
): string {
  return rewritePresignedUrl(presignedUrl, resolveAzuriteEndpoint(env));
}
