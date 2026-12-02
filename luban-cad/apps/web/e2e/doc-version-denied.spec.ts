/**
 * S6 Stage 0b：DOC_VERSION_* 写拒绝真栈骨架（**默认 skip；未由默认 CI 运行，
 * 不宣称 PASS**）。
 *
 * 目标：在一个版本被拒的文档上验证服务端稳定码到达真栈客户端，且
 * `applyFeatureOp` / `createPartStudio` 被拒后本地特征树与 scope 列表零变更、
 * 无自动重试。
 *
 * 默认 skip：`E2E_DOC_VERSION_SCOPE_ID` 未设置时不运行。仓库已包含版本阻断
 * 夹具 `e2e/imodel-fixtures/doc-version-legacy.bim`（1.0.1，无版本记录）与
 * `doc-version-current.bim`（1.0.2 控制组）；它们由私有 backend 夹具生成器
 * 产生，但本 spec 不依赖生成器存在即可 skip。只有夹具 + 隔离真栈 + scope 均
 * 就绪时才运行；否则如实 skip，不得以 skip 冒充 PASS，也不得伪造证据。
 *
 * ── 夹具要求（由私有 backend 夹具生成器产生）──────────────────────────────
 * 1. BIS 文档导入 LubanCAD schema 的**旧版本**（1.0.1），或缺少当前
 *    `LubanDocumentVersion` 记录 → 写路径应返回 DOC_VERSION_LEGACY_WRITE_BLOCKED
 *    / DOC_VERSION_MISSING（读路径允许只读打开）。
 * 2. 含一个完整 scoped Part Studio（DefinitionPartition + PhysicalPartition +
 *    默认物理视图），以便编辑器可连接并打开固定 scope。
 * 3. 不要手工编辑 `.bim`；需要再生时由私有 backend 夹具生成器产出，并保持
 *    SHA-256 与 fixture README 一致。
 *
 * ── 环境变量 ────────────────────────────────────────────────────────────────
 * - `E2E_DOC_VERSION_BLOCKED_BIM`（可选）：夹具路径；缺省
 *   `e2e/imodel-fixtures/doc-version-legacy.bim`（相对 `apps/web`）。
 * - `E2E_DOC_VERSION_SCOPE_ID`（**必填**）：夹具内完整 scope 的 id（URL `?model=`）。
 * - `E2E_DOC_VERSION_EXPECTED_CODE`（可选）：期望稳定码；缺省
 *   `DOC_VERSION_LEGACY_WRITE_BLOCKED`。
 *
 * ── 隔离栈运行方式 ──────────────────────────────────────────────────────────
 * ```powershell
 * # 1) 仓根起隔离栈（Hub :5400 / MS :5401 / webhook-agent :5402 / web :5300）
 * powershell -NoProfile -File scripts/quickstart.ps1
 *
 * # 2) 夹具已在仓库内；如确需再生，使用私有 backend 夹具生成器（细节不写入公开仓）
 *
 * # 3) 在 luban-cad/apps/web 下带 env 运行本 spec（真实栈，workers=1）
 * $env:E2E_DOC_VERSION_BLOCKED_BIM = 'e2e/imodel-fixtures/doc-version-legacy.bim'
 * $env:E2E_DOC_VERSION_SCOPE_ID = '<fixture-scope-id>'
 * corepack pnpm@10 run test:e2e -- doc-version-denied.spec.ts
 * ```
 * 说明：`test:e2e` 先跑 e2e 专用 tsc，再起 Playwright；web dev server 需带
 * `VITE_E2E_HOOKS=true`（`playwright.config.ts` 的 webServer env 已内置）。
 * 若用 `PLAYWRIGHT_BASE_URL` 指向栈内发布镜像，该镜像须以
 * `scripts/rebuild-web.ps1 -E2EHooks true` 构建，否则页内 RPC 桥缺席。本 spec
 * 经 `window.__lubanE2EApp.callFeatureRpc` 走页面自身 WS 会话。
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import type { FeatureOp } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  authHeaders,
  borrowWriteLease,
  collectConsoleErrors,
  createPartStudioRpc,
  getApiToken,
  getFeatureTreeRpc,
  listPartStudiosRpc,
  openBModelPartStudio,
  previewFeatureOpRpc,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

const FIXTURE_PATH =
  process.env.E2E_DOC_VERSION_BLOCKED_BIM ?? 'e2e/imodel-fixtures/doc-version-legacy.bim';
const FIXTURE_ABS = resolve(process.cwd(), FIXTURE_PATH);
const SCOPE_ID = process.env.E2E_DOC_VERSION_SCOPE_ID;
const EXPECTED_CODE =
  process.env.E2E_DOC_VERSION_EXPECTED_CODE ?? 'DOC_VERSION_LEGACY_WRITE_BLOCKED';
/** 隔离夹具栈可由外部 seed 脚本提供 iTwin/iModel；缺省仍走 fromBaseline 自建。 */
const ENV_ITWIN_ID = process.env.E2E_DOC_VERSION_ITWIN_ID;
const ENV_IMODEL_ID = process.env.E2E_DOC_VERSION_IMODEL_ID;
const HAS_ENV_IDS = Boolean(ENV_ITWIN_ID && ENV_IMODEL_ID);

/** Hub 变更集头（零写断言：拒绝路径不得产生新 changeset）。兼容 `{changesets}` 与裸数组。 */
async function readHubChangesetHead(
  request: import('@playwright/test').APIRequestContext,
  token: string,
  imodelId: string,
): Promise<{ count: number; head: number | null }> {
  const response = await request.get(`/imodels/${imodelId}/changesets?$top=50`, {
    headers: authHeaders(token),
  });
  expect(response.ok(), 'changeset 列表查询失败').toBeTruthy();
  const body = (await response.json()) as
    | { changesets?: Array<{ index: number }> }
    | Array<{ index: number }>;
  const rows = Array.isArray(body) ? body : (body.changesets ?? []);
  const head = rows.reduce<number | null>(
    (max, row) => (max === null || row.index > max ? row.index : max),
    null,
  );
  return { count: rows.length, head };
}

const FIXTURE_PROJECT = 'E2E DOC_VERSION 夹具';
const FIXTURE_IMODEL = 'E2E DOC_VERSION Legacy';

/**
 * skip 原因（null=可运行）。夹具/scope 任一缺失都 skip：绝不把“没有夹具”
 * 跑成“写门通过”。
 */
const skipReason = !HAS_ENV_IDS && !existsSync(FIXTURE_ABS)
  ? `缺少 DOC_VERSION 夹具 ${FIXTURE_PATH}（需私有仓 luban-backend 生成；见文件头）`
  : !SCOPE_ID
    ? '缺少 E2E_DOC_VERSION_SCOPE_ID（夹具内完整 Part Studio scope id）'
    : null;

test.describe('S6 DOC_VERSION 写拒绝（真栈骨架）', () => {
  test.skip(skipReason !== null, skipReason ?? '');
  test.describe.configure({ mode: 'serial' });

  let ids: SeedImodelRef;

  test.beforeAll(async ({ request }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS);
    ids = HAS_ENV_IDS
      // 隔离栈：夹具已由外部 seed 脚本从同一 .bim 上传；不得再删建（保留同一
      // iModelId 供后端真栈证据与前端 E2E 对齐）。
      ? { itwinId: ENV_ITWIN_ID!, imodelId: ENV_IMODEL_ID! }
      : await resetFixtureImodel(request, await getApiToken(), {
        projectName: FIXTURE_PROJECT,
        imodelName: FIXTURE_IMODEL,
        bModel: true,
        fixturePath: FIXTURE_PATH,
      });
  });

  test('FeatureOp/PartStudio 写被拒：稳定码可见 + 本地零变更 + 无自动重试', async ({ page, request }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 300_000);
    const consoleErrors = collectConsoleErrors(page);
    const token = await getApiToken();

    // 打开夹具内固定 scope（版本被拒的文档仍可读打开；open helper 等待连接 +
    // canvas，并注册页内 RPC 桥的 activePage）。
    const ctx = await openBModelPartStudio(page, ids, SCOPE_ID!);
    const lease = await borrowWriteLease(ctx, token, 'doc-version-gate-e2e');

    const changesetsBefore = await readHubChangesetHead(request, token, ids.imodelId);
    const treeBefore = await getFeatureTreeRpc(ctx, token, ctx.scopeId);
    const beforeIds = treeBefore.map((entry) => entry.id);

    // 1) FeatureOp 写/预览：服务端稳定码拒绝，前端页内桥原样带回结果。
    const featureOp: FeatureOp = {
      kind: 'insertFeature',
      featureType: 'extrude',
      params: { profile: [], distance: 10 },
    };
    const denial = await applyFeatureOpRpc(ctx, featureOp, lease, token, ctx.scopeId);
    expect(denial.ok).toBe(false);
    if (denial.ok)
      throw new Error('DOC_VERSION 门允许了写操作（期望拒绝）');
    expect(denial.error).toContain(EXPECTED_CODE);
    const preview = await previewFeatureOpRpc(ctx, featureOp, lease, token, ctx.scopeId);
    expect(preview.ok).toBe(false);
    if (preview.ok)
      throw new Error('DOC_VERSION 门允许了预览（期望拒绝）');
    expect(preview.error).toContain(EXPECTED_CODE);

    // 2) PartStudio 注册表写：RPC throw 携带稳定码，scope 列表零变更。
    const studiosBefore = await listPartStudiosRpc(ctx, token);
    const beforeStudioIds = studiosBefore.map((studio) => studio.id);
    await expect(createPartStudioRpc(ctx, 'DOC_VERSION Denied', lease, token)).rejects.toThrow(
      EXPECTED_CODE,
    );
    const studiosAfter = await listPartStudiosRpc(ctx, token);
    expect(studiosAfter.map((studio) => studio.id)).toEqual(beforeStudioIds);

    // 3) 无本地变更/自动重试：喂给页内的拒绝不得改树、不得排队自动推送。
    //    autosave 只允许 idle；DOC_VERSION_* 若进入推送失败通道会写 data-error-code。
    const autosave = page.getByTestId('part-studio-autosave-state');
    await expect(autosave).toHaveAttribute('data-state', 'idle');
    expect(await autosave.getAttribute('data-error-code')).toBeFalsy();
    await page.waitForTimeout(3_000);
    await expect(autosave).toHaveAttribute('data-state', 'idle');
    expect(await autosave.getAttribute('data-error-code')).toBeFalsy();

    const treeAfter = await getFeatureTreeRpc(ctx, token, ctx.scopeId);
    expect(treeAfter.map((entry) => entry.id)).toEqual(beforeIds);
    const changesetsAfter = await readHubChangesetHead(request, token, ids.imodelId);
    expect(changesetsAfter).toEqual(changesetsBefore);
    // 读会话必须仍连接（拒绝不得把编辑器打崩/重连）。
    await expect(page.getByTestId('part-studio-status-connection')).toHaveText('已连接');

    // 无未处理的页面错误（稳定拒绝必须被正常呈现，不得成为 unhandled rejection）。
    expect(consoleErrors).toEqual([]);
  });
});
