/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * e2e baseline Azurite endpoint 解析回归（vitest，非 Playwright）：
 * 1) 显式 E2E_AZURITE_ENDPOINT 优先，隔离栈可用任意 origin；
 * 2) 默认本地栈（未设或显式默认 Hub）沿用 127.0.0.1:10500；
 * 3) 非默认 Hub 且未显式设置 endpoint → 上传前抛错（fail closed）；
 * 4) 畸形/非 http(s) endpoint → 抛错；
 * 5) 改写只动 scheme/host/port，presigned path/query 逐字保留。
 *
 * 纯函数测试，不连 Hub/MS/WA/Azurite，也不读真实进程环境。
 */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_E2E_AZURITE_ENDPOINT,
  DEFAULT_E2E_HUB_URL,
  resolveAzuriteEndpoint,
  resolveBaselineUploadUrl,
  rewritePresignedUrl,
} from './azuriteEndpoint';

/** Hub 签发的典型 presigned URL：容器网络 host + 账号/容器/对象 path + SAS query。 */
const PRESIGNED_URL =
  'http://azurite:10000/devstoreaccount1/seed-baselines/baseline%20v1.bim' +
  '?sv=2024-08-04&ss=b&srt=sco&sp=rw&sig=abc%2Fdef%3D&st=2026-01-01T00%3A00%3A00Z';

const DEFAULT_ENDPOINT_ORIGIN = new URL(DEFAULT_E2E_AZURITE_ENDPOINT).origin;

function expectResolverError(env: Record<string, string | undefined>, pattern: RegExp): void {
  expect(() => resolveAzuriteEndpoint(env)).toThrow(pattern);
}

describe('resolveAzuriteEndpoint', () => {
  it('显式 E2E_AZURITE_ENDPOINT 优先：隔离 Hub 使用隔离 Azurite 端口', () => {
    const endpoint = resolveAzuriteEndpoint({
      E2E_HUB_URL: 'http://127.0.0.1:15400',
      E2E_AZURITE_ENDPOINT: 'http://127.0.0.1:11500',
    });
    expect(endpoint.origin).toBe('http://127.0.0.1:11500');
    expect(endpoint.pathname).toBe('/');
  });

  it('显式 endpoint 可覆盖默认 Hub 的默认目标；https origin 同样接受', () => {
    const endpoint = resolveAzuriteEndpoint({
      E2E_HUB_URL: DEFAULT_E2E_HUB_URL,
      E2E_AZURITE_ENDPOINT: 'https://storage.internal:8443',
    });
    expect(endpoint.origin).toBe('https://storage.internal:8443');
  });

  it('默认本地栈：未设置 Hub/endpoint 时沿用 127.0.0.1:10500', () => {
    expect(resolveAzuriteEndpoint({}).origin).toBe(DEFAULT_ENDPOINT_ORIGIN);
  });

  it('显式默认 Hub（含尾斜杠/大小写差异）仍走默认本地 Azurite', () => {
    expect(resolveAzuriteEndpoint({ E2E_HUB_URL: DEFAULT_E2E_HUB_URL }).origin).toBe(
      DEFAULT_ENDPOINT_ORIGIN,
    );
    expect(resolveAzuriteEndpoint({ E2E_HUB_URL: 'http://localhost:5400/' }).origin).toBe(
      DEFAULT_ENDPOINT_ORIGIN,
    );
    expect(resolveAzuriteEndpoint({ E2E_HUB_URL: 'HTTP://LOCALHOST:5400' }).origin).toBe(
      DEFAULT_ENDPOINT_ORIGIN,
    );
  });

  it('非默认 Hub 且未显式设置 endpoint → 上传前 fail closed', () => {
    for (const hub of [
      'http://127.0.0.1:15400',
      'http://localhost:15400',
      'http://localhost:5401', // 端口不同同样不是默认 Hub
      '', // 显式空串按非默认/畸形处理，不回落 live
      'not-a-url',
    ]) {
      expectResolverError({ E2E_HUB_URL: hub }, /E2E_AZURITE_ENDPOINT/);
      expectResolverError({ E2E_HUB_URL: hub }, /E2E_HUB_URL/);
      expectResolverError({ E2E_HUB_URL: hub }, /拒绝上传 baseline/);
    }
  });

  it('非默认 MS/WA/Playwright base 同样 fail closed（不能只检查 Hub）', () => {
    for (const [key, value] of [
      ['E2E_MS_URL', 'http://127.0.0.1:15401'],
      ['E2E_WA_URL', 'http://localhost:15402'],
      ['PLAYWRIGHT_BASE_URL', 'http://127.0.0.1:5301'],
    ] as const) {
      expectResolverError({ [key]: value }, /E2E_AZURITE_ENDPOINT/);
      expectResolverError({ [key]: value }, new RegExp(key));
      expectResolverError({ [key]: value }, /拒绝上传 baseline/);
    }
  });

  it('显式默认 MS/WA/Playwright base 仍走默认本地 Azurite', () => {
    expect(
      resolveAzuriteEndpoint({
        E2E_MS_URL: 'http://localhost:5401',
        E2E_WA_URL: 'http://localhost:5402/',
        PLAYWRIGHT_BASE_URL: 'http://localhost:5300',
      }).origin,
    ).toBe(DEFAULT_ENDPOINT_ORIGIN);
  });

  it('显式 endpoint 为空串/畸形/非 http(s)/带路径或凭据 → 抛错', () => {
    for (const bad of [
      '',
      '   ',
      'not-a-url',
      'ftp://127.0.0.1:11500',
      'file:///tmp/azurite',
      'http://',
      'http://127.0.0.1:99999',
      'http://127.0.0.1:11500/devstoreaccount1',
      'http://127.0.0.1:11500/?x=1',
      'http://127.0.0.1:11500/#frag',
      'http://user:pass@127.0.0.1:11500',
    ]) {
      expectResolverError({ E2E_AZURITE_ENDPOINT: bad }, /E2E_AZURITE_ENDPOINT/);
    }
  });
});

describe('rewritePresignedUrl / resolveBaselineUploadUrl', () => {
  const source = new URL(PRESIGNED_URL);

  it('只改写 scheme/host/port，presigned path/query 逐字保留', () => {
    const rewritten = rewritePresignedUrl(PRESIGNED_URL, new URL('http://127.0.0.1:11500'));
    const actual = new URL(rewritten);
    expect(actual.protocol).toBe('http:');
    expect(actual.host).toBe('127.0.0.1:11500');
    expect(actual.pathname).toBe(source.pathname);
    expect(actual.search).toBe(source.search);
    expect(actual.hash).toBe('');
  });

  it('https endpoint 同样只换 origin，SAS query 不被重排/改写', () => {
    const rewritten = rewritePresignedUrl(PRESIGNED_URL, new URL('https://storage.internal:8443'));
    const actual = new URL(rewritten);
    expect(actual.origin).toBe('https://storage.internal:8443');
    expect(actual.pathname).toBe(source.pathname);
    expect(actual.search).toBe(source.search);
  });

  it('默认本地 case 经 resolveBaselineUploadUrl 得到默认 Azurite origin + 原 path/query', () => {
    const rewritten = resolveBaselineUploadUrl(PRESIGNED_URL, {});
    const actual = new URL(rewritten);
    expect(actual.origin).toBe(DEFAULT_ENDPOINT_ORIGIN);
    expect(actual.pathname).toBe(source.pathname);
    expect(actual.search).toBe(source.search);
  });

  it('隔离 case 经 resolveBaselineUploadUrl 使用显式 endpoint', () => {
    const rewritten = resolveBaselineUploadUrl(PRESIGNED_URL, {
      E2E_HUB_URL: 'http://127.0.0.1:15400',
      E2E_AZURITE_ENDPOINT: 'http://127.0.0.1:20500',
    });
    const actual = new URL(rewritten);
    expect(actual.origin).toBe('http://127.0.0.1:20500');
    expect(actual.pathname).toBe(source.pathname);
    expect(actual.search).toBe(source.search);
  });

  it('隔离 Hub 漏配 endpoint 时 resolveBaselineUploadUrl 在改写前抛错', () => {
    expect(() =>
      resolveBaselineUploadUrl(PRESIGNED_URL, { E2E_HUB_URL: 'http://127.0.0.1:15400' }),
    ).toThrow(/E2E_AZURITE_ENDPOINT/);
  });

  it('Hub 返回非 http(s)/畸形 uploadUrl → 抛错', () => {
    expect(() => rewritePresignedUrl('not-a-url', new URL('http://127.0.0.1:11500'))).toThrow(
      /uploadUrl/,
    );
    expect(() =>
      rewritePresignedUrl('ftp://azurite:10000/devstoreaccount1/x', new URL('http://127.0.0.1:11500')),
    ).toThrow(/uploadUrl/);
  });
});
