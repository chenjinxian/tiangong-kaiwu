/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * E2E Seed 自管库重置助手（M5-T4 复测隔离）：按名删旧建新并等待 baseline initialized。
 * 原 auth.setup 的每轮重置逻辑抽成可复用单元——建模用例若同文件连续多个，
 * 必须在各自 beforeEach 重置，否则前一用例的特征会污染后一用例计数与体积。
 *
 * P2.6a B/A 双种子：
 * - A 旧文档种子（未标记 iTwin `测试项目` / `E2E Seed`）：只读规格与文档中心/
 *   详情页真实数据锚点；行为与 P2.6 前逐字一致（只按名删 E2E Seed，人工调试库
 *   零接触）。
 * - B-model 种子（`E2E B 项目` / `E2E B Seed`）：项目创建时带
 *   `data.luban = { modelMode:'B', schemaVersion:1 }` 标记（读模型唯一裁决点见
 *   `src/clients/itwins/types.ts#isBModelItwin`）；默认 Part Studio 不在此处
 *   创建——第一次编辑器打开时由解析器经注册表创建（helpers.openSeedImodelEditor
 *   从 `?model=` 派生 scope）。
 *
 * 安全纪律（P2.6a review L3/L4/L7）：
 * - 一律按名定位，列表统一 `$top=200`（hub clampTop 上限）；同名项 ≥2 直接抛错，
 *   绝不任取第一个（reset/open 各自择行会「重置一个库、打开另一个库」）。
 * - 删除只命中本种子名下的 iModel（同项目内人工库不碰）；重复名不删，先红。
 * - B 项目标记必须**精确**匹配 P2.1 形态（modelMode='B' 且 schemaVersion=1）；
 *   未标记/版本不符视为人工同名项目，不删改未知数据，直接红（hub 的
 *   PATCH /itwins 不支持改 `data`，无法原地补标记）。
 * - 重置返回的 `{itwinId, imodelId}` 应原样传给 open helper（openSeedImodelEditor/
 *   openBModelEditor 的可选 ids），保证 reset 与 open 指向同一行。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import {
  B_MODEL_MARKER,
  B_SEED_IMODEL_NAME,
  B_SEED_PROJECT_NAME,
  E2E_IMODEL_NAME,
  SEED_PROJECT_NAME,
} from './fixtures';
import {
  apiFindDocumentByName,
  authHeaders,
  SEED_PAGE_SIZE,
  uniqueMatch,
} from './helpers';
import { resolveAzuriteEndpoint, rewritePresignedUrl } from './azuriteEndpoint';

/** 种子项目 + 其下种子 iModel 的 id（A/B 通用；B 另有 scope 由 helpers 派生）。 */
export interface SeedImodelRef {
  itwinId: string;
  imodelId: string;
}

/**
 * P2.8：baseline 传播竞态已由 webhook-agent 的确认前可读回读关闭（manifest +
 * 全部 block 下载验证通过后才 POST /baselinefile）。`initialized` 现在蕴含
 * 「CloudSqlite 容器可读」，seed/scratch 构造器不再需要 15s 传播窗。
 */

/**
 * 单次种子重置的最坏预算（P2.6c2 F4，P2.8 删除 settle 后修正）：`resetSeedImodel`
 * 轮询 110×5s=550s；再加列表/删除/创建/网络余量。所有 `reset*Seed` 调用点的
 * `test.setTimeout` 必须 ≥ 本值——低于最坏链时超时会抢在 helper 诊断之前（且可能
 * 停在「已删旧库、未初始化」的中间态）。auth.setup 的双种子预算 1_300_000ms
 * 覆盖 2×最坏链（2×550s=1100s）+ 认证/网络余量；单种子调用点统一用本值
 * （1_200_000ms）留足余量。
 */
export const SEED_RESET_TIMEOUT_MS = 1_200_000;

/** 种子重置 + 一次编辑器首开/UI 路径的用例预算（reset 最坏 + 打开余量）。 */
export const SEED_AND_OPEN_TIMEOUT_MS = SEED_RESET_TIMEOUT_MS + 300_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Baseline 轮询的 fail-fast：401/403/429（会话轮换或 Hub 限流）以及任何其它
 * 非 2xx 必须在解析 body 前直接失败，不能退化成 110×5s 的空转轮询。
 */
function assertPollResponseOk(response: APIResponse, label: string): void {
  if (response.ok()) return;
  const status = response.status();
  const hint = status === 401 || status === 403 || status === 429
    ? '；认证会话可能已轮换或 Hub 限流，停止轮询'
    : '';
  throw new Error(`${label} 状态查询失败：HTTP ${status}${hint}`);
}

/**
 * 精确 P2.1 B 标记（L4）：`data.luban.modelMode === 'B'` **且**
 * `data.luban.schemaVersion === 1`。纯函数，供 seed 自检与回归测试共用。
 */
export function hasExactBModelMarker(data: Record<string, unknown> | undefined): boolean {
  const luban = data?.luban;
  if (!luban || typeof luban !== 'object') return false;
  const marker = luban as Record<string, unknown>;
  return marker.modelMode === 'B' && marker.schemaVersion === 1;
}

/** 按名确保种子项目在场；缺失时自愈重建（A：未标记；B：带标记）。同名 ≥2 抛错。 */
export async function ensureSeedProject(
  request: APIRequestContext,
  accessToken: string,
  projectName: string,
  data?: Record<string, unknown>,
): Promise<string> {
  const existing = await apiFindDocumentByName(request, projectName, accessToken);
  if (existing) return existing.id;
  const created = await request.post('/itwins', {
    headers: authHeaders(accessToken),
    // subClass-only：class 由 hub 派生（Project → Endeavor）；pre-P0 hub
    // 剥离未知 subClass 并缺省 class，种子在滚动升级窗口内同样可建。
    data: { displayName: projectName, subClass: 'Project', ...(data ? { data } : {}) },
  });
  expect(created.status(), `种子项目缺失且自愈重建失败：HTTP ${created.status()}`).toBe(201);
  return ((await created.json()) as { iTwin: { id: string } }).iTwin.id;
}

/** 读项目标记（B 种子自检；`GET /itwins/:id` → `{ iTwin }`）。 */
async function readItwinData(
  request: APIRequestContext,
  accessToken: string,
  itwinId: string,
): Promise<Record<string, unknown> | undefined> {
  const detail = await request.get(`/itwins/${itwinId}`, { headers: authHeaders(accessToken) });
  expect(detail.ok(), `项目详情查询失败（${itwinId}）：HTTP ${detail.status()}`).toBeTruthy();
  const body = (await detail.json()) as { iTwin?: { data?: Record<string, unknown> } };
  return body.iTwin?.data;
}

/**
 * B 项目必须带**精确** P2.1 标记；否则视为人工同名项目——不删改，直接红（L4）。
 * `projectName` 只用于诊断文案（缺省 B 种子项目名）；不影响标记校验。
 */
export async function assertBModelProject(
  request: APIRequestContext,
  accessToken: string,
  itwinId: string,
  projectName: string = B_SEED_PROJECT_NAME,
): Promise<void> {
  const data = await readItwinData(request, accessToken, itwinId);
  if (!hasExactBModelMarker(data)) {
    throw new Error(
      `B 种子项目 ${projectName}（${itwinId}）未带精确标记 ` +
        `data.luban={modelMode:'B',schemaVersion:1}（实得 ${JSON.stringify(data?.luban)}）——` +
        '拒绝删改未知同名项目；请人工删除该项目后重跑 auth.setup',
    );
  }
}

/** 按名重置项目内的种子 iModel（删旧建新 + 轮询 initialized；P2.8 起无 settle 等待）。 */
export async function resetSeedImodel(
  request: APIRequestContext,
  accessToken: string,
  itwinId: string,
  imodelName: string,
): Promise<string> {
  const listResponse = await request.get(`/imodels?iTwinId=${itwinId}&$top=${SEED_PAGE_SIZE}`, {
    headers: authHeaders(accessToken),
  });
  expect(listResponse.ok(), 'iModel 列表查询失败').toBeTruthy();
  const { iModels } = (await listResponse.json()) as {
    iModels?: Array<{ id: string; displayName?: string; name?: string; state?: string }>;
  };
  // L3：同名重复不删（否则可能误删人工库/另一行），先红要求人工清理。
  const existing = uniqueMatch(
    iModels ?? [],
    (imodel) => imodel.displayName ?? imodel.name,
    imodelName,
    '种子库',
  );
  if (existing) {
    const deleted = await request.delete(`/imodels/${existing.id}`, {
      headers: authHeaders(accessToken),
    });
    expect(deleted.status(), `种子旧库删除失败（${imodelName}）：HTTP ${deleted.status()}`).toBe(204);
  }

  const created = await request.post('/imodels', {
    headers: authHeaders(accessToken),
    data: { iTwinId: itwinId, name: imodelName },
  });
  expect(created.status(), `种子创建失败（${imodelName}）：HTTP ${created.status()}`).toBe(201);
  const seedImodel = ((await created.json()) as { iModel: { id: string } }).iModel;

  let state = 'unknown';
  for (let i = 0; i < 110; i++) {
    const detail = await request.get(`/imodels/${seedImodel.id}`, {
      headers: authHeaders(accessToken),
    });
    assertPollResponseOk(detail, `种子 ${imodelName}`);
    const body = (await detail.json()) as { iModel?: { state?: string } };
    state = body.iModel?.state ?? 'unknown';
    if (state === 'initialized') break;
    if (state === 'failed' || state === 'missingFiles') {
      throw new Error(
        `种子 ${imodelName} baseline 终态 ${state}（查 docker compose logs webhook-agent）`,
      );
    }
    await sleep(5000);
  }
  expect(state, `种子 ${imodelName} 未在预算内 initialized（最后 state=${state}）`).toBe('initialized');
  // P2.8：WA 确认前回读 manifest/blocks；initialized 即可立即 open（无 settle）。
  return seedImodel.id;
}

/**
 * A 旧文档种子重置（未标记项目 + `E2E Seed`）。
 * 保留给 A 只读规格/文档中心/详情页；编辑规格一律用 `resetBModelSeed`。
 * 返回值应传给 open helper（L3：同一行）。
 */
export async function resetE2eSeed(
  request: APIRequestContext,
  accessToken: string,
): Promise<SeedImodelRef> {
  const itwinId = await ensureSeedProject(request, accessToken, SEED_PROJECT_NAME);
  const imodelId = await resetSeedImodel(request, accessToken, itwinId, E2E_IMODEL_NAME);
  return { itwinId, imodelId };
}

/**
 * B-model 种子重置（精确标记项目 + `E2E B Seed`）。
 * 项目缺失时带标记自愈创建；已存在则校验精确标记（不满足即红，见文件头安全纪律）。
 * 默认 Part Studio 不预建——首开编辑器由解析器创建，scope id 由 helpers 派生。
 * 返回值应传给 `openSeedImodelEditor(page, ids)`（L3：reset/open 同一行）。
 */
export async function resetBModelSeed(
  request: APIRequestContext,
  accessToken: string,
  options: { projectName?: string; imodelName?: string } = {},
): Promise<SeedImodelRef> {
  const projectName = options.projectName?.trim() || B_SEED_PROJECT_NAME;
  const imodelName = options.imodelName?.trim() || B_SEED_IMODEL_NAME;
  const itwinId = await ensureSeedProject(
    request,
    accessToken,
    projectName,
    B_MODEL_MARKER,
  );
  await assertBModelProject(request, accessToken, itwinId, projectName);
  const imodelId = await resetSeedImodel(request, accessToken, itwinId, imodelName);
  return { itwinId, imodelId };
}

/**
 * P2.8 夹具种子：按 fromBaseline 上传一个已提交的 .bim，并由 webhook-agent
 * `/baseline/process` 转成 CloudSqlite baseline。用于 A 几何/半图真栈门。
 *
 * 依赖：hub `POST /imodels {creationMode:'fromBaseline', baselineFile.size}` →
 * `baselinefile/upload` presigned PUT（目标 origin 由 E2E_AZURITE_ENDPOINT
 * 解析；默认本地栈为宿主 127.0.0.1:10500，非默认 Hub 未显式设置时 fail closed）→
 * `baselinefile` 确认 → WA 转换/回读 → 轮询 initialized。
 */
export async function resetFixtureImodel(
  request: APIRequestContext,
  accessToken: string,
  opts: {
    projectName: string;
    imodelName: string;
    bModel?: boolean;
    fixturePath: string;
  },
): Promise<SeedImodelRef> {
  // 上传目标必须在任何 Hub 写操作之前解析：隔离栈漏配 E2E_AZURITE_ENDPOINT
  // 时立即失败，避免把 baseline 推进默认/live Azurite（见 azuriteEndpoint.ts）。
  const azuriteEndpoint = resolveAzuriteEndpoint();
  const itwinId = await ensureSeedProject(
    request,
    accessToken,
    opts.projectName,
    opts.bModel ? B_MODEL_MARKER : undefined,
  );
  if (opts.bModel) {
    const data = await readItwinData(request, accessToken, itwinId);
    if (!hasExactBModelMarker(data)) {
      throw new Error(
        `夹具项目 ${opts.projectName}（${itwinId}）未带精确 B 标记——拒绝删改未知同名项目`,
      );
    }
  }

  const listResponse = await request.get(`/imodels?iTwinId=${itwinId}&$top=${SEED_PAGE_SIZE}`, {
    headers: authHeaders(accessToken),
  });
  expect(listResponse.ok(), '夹具 iModel 列表查询失败').toBeTruthy();
  const { iModels } = (await listResponse.json()) as {
    iModels?: Array<{ id: string; displayName?: string; name?: string }>;
  };
  const existing = uniqueMatch(
    iModels ?? [],
    (imodel) => imodel.displayName ?? imodel.name,
    opts.imodelName,
    '夹具库',
  );
  if (existing) {
    const deleted = await request.delete(`/imodels/${existing.id}`, {
      headers: authHeaders(accessToken),
    });
    expect(deleted.status(), `夹具旧库删除失败（${opts.imodelName}）：HTTP ${deleted.status()}`).toBe(204);
  }

  const bytes = readFileSync(resolve(opts.fixturePath));
  const created = await request.post('/imodels', {
    headers: authHeaders(accessToken),
    data: {
      iTwinId: itwinId,
      name: opts.imodelName,
      creationMode: 'fromBaseline',
      baselineFile: { size: bytes.length },
    },
  });
  expect(created.status(), `夹具创建失败（${opts.imodelName}）：HTTP ${created.status()}`).toBe(201);
  const imodelId = ((await created.json()) as { iModel: { id: string } }).iModel.id;

  const initiate = await request.post(`/imodels/${imodelId}/baselinefile/upload`, {
    headers: authHeaders(accessToken),
    data: { fileName: 'baseline.bim', fileSize: bytes.length },
  });
  expect(initiate.ok(), `夹具 baseline 上传初始化失败：HTTP ${initiate.status()}`).toBeTruthy();
  const uploadInfo = (await initiate.json()) as { uploadUrl: string; filePath: string };

  // hub 的 presigned URL 以容器网络 host 签发（azurite:10000）；只改写
  // scheme/host/port 到显式解析出的宿主 Azurite，path/query（含 SAS）原样保留。
  const uploadUrl = rewritePresignedUrl(uploadInfo.uploadUrl, azuriteEndpoint);
  const put = await request.put(uploadUrl, {
    data: bytes,
    headers: { 'x-ms-blob-type': 'BlockBlob' },
  });
  expect(put.ok(), `夹具 baseline PUT 失败：HTTP ${put.status()}`).toBeTruthy();

  const complete = await request.post(`/imodels/${imodelId}/baselinefile`, {
    headers: authHeaders(accessToken),
    data: { fileName: 'baseline.bim', fileSize: bytes.length },
  });
  expect(complete.ok(), `夹具 baseline 确认失败：HTTP ${complete.status()}`).toBeTruthy();

  // 原始 .bim → CloudSqlite 由 WA 转换（hub 不再自动触发用户 baseline 转换）。
  // G1 B2：WA `/baseline/process` 要求内部 API key；从进程环境或仓库根 .env
  // 读取，避免把密钥写进测试代码/日志。
  const internalApiKey =
    process.env.IMODELHUB_API_KEY ??
    process.env.AGENT_API_KEY ??
    (() => {
      try {
        const line = readFileSync(resolve(process.cwd(), '../../../.env'), 'utf8')
          .split(/\r?\n/)
          .find((entry) => entry.startsWith('IMODELHUB_API_KEY='));
        return line?.slice('IMODELHUB_API_KEY='.length);
      } catch {
        return undefined;
      }
    })();
  const processed = await request.post(`${process.env.E2E_WA_URL ?? 'http://localhost:5402'}/baseline/process`, {
    headers: internalApiKey ? { 'x-api-key': internalApiKey } : undefined,
    data: {
      iModelId: imodelId,
      iTwinId: itwinId,
      sourceBlobPath: uploadInfo.filePath,
      fileSize: bytes.length,
    },
  });
  // 202=本次受理；200=hub 已先一步触发同一 iModel 的转换（WA 单飞返回
  // "Already being processed"）。两者都进入下面的 initialized 轮询。
  expect([200, 202], `WA baseline 转换请求失败：HTTP ${processed.status()}`).toContain(processed.status());

  let state = 'unknown';
  for (let i = 0; i < 110; i++) {
    const detail = await request.get(`/imodels/${imodelId}`, { headers: authHeaders(accessToken) });
    assertPollResponseOk(detail, `夹具 ${opts.imodelName}`);
    state = ((await detail.json()) as { iModel?: { state?: string } }).iModel?.state ?? 'unknown';
    if (state === 'initialized') break;
    if (state === 'failed' || state === 'missingFiles') {
      throw new Error(`夹具 ${opts.imodelName} baseline 终态 ${state}（查 docker compose logs webhook-agent）`);
    }
    await sleep(5000);
  }
  expect(state, `夹具 ${opts.imodelName} 未在预算内 initialized（最后 state=${state}）`).toBe('initialized');
  return { itwinId, imodelId };
}

/** auth.setup 用：A + B 双种子一次重置（顺序执行——baseline 生成串行更稳）。 */
export async function resetE2eSeeds(
  request: APIRequestContext,
  accessToken: string,
): Promise<{ legacy: SeedImodelRef; b: SeedImodelRef }> {
  const legacy = await resetE2eSeed(request, accessToken);
  const b = await resetBModelSeed(request, accessToken);
  return { legacy, b };
}
