/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * web e2e 独立 config（M5-T5，切换门禁第 1 条「七页 e2e 全绿」的载体）：
 * - baseURL :5300（web dev server，vite.config.ts 同端口——C2 退役迁入，
 *   过渡期 :5310 已废；webServer 复用在场实例——常态开发态 dev 已在跑，不重复起进程）；
 * - workers=1 + retries 0（红即真红；编辑器用例共享 MS briefcase/WebGL 资源，
 *   串行是旧应用 2026-10-03 实测纪律，web 沿用）；
 * - projects：setup（auth.setup.ts，API 取 token 零限流消耗）→ chromium 依赖
 *   setup——消费方经 helpers.loginWithSession 注入 sessionStorage
 *   `luban-next-auth`（M3-T8/M4-T9 会话注入手法，MS 登录限流 100/15min）；
 * - 中文断言稳定：locale 钉 zh-CN（i18n navigator 探测落中文，同旧应用（已删除）口径）。
 */

import { defineConfig, devices } from '@playwright/test';

/**
 * 发布产物 e2e（P2.7）：显式设置 `PLAYWRIGHT_BASE_URL`（如栈内 nginx
 * `http://localhost:5301`）时，测试对象是外部已部署的 web，不再自起/复用
 * :5300 dev server——webServer 的 url 固定 :5300，外部基址下自起一个
 * **不被测试** 的 dev server 只会增加资源与时序噪声，且其失败会阻断发布
 * 产物验证。未设置时行为完全不变（本地 dev :5300 + 复用/自起）。
 */
const externalBaseUrl = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: './e2e',

  /* e2e 下 vitest 单测统一命名 *.unit.test.ts（如 azuriteEndpoint.unit.test.ts）；
   * Playwright 缺省 testMatch 也收 *.test.ts，不排除会把单测当 spec 执行。
   * 其余历史 *.test.ts（e2e/examples/live/*.test.ts）仍是 Playwright 用例。 */
  testIgnore: /.*\.unit\.test\.ts/,

  /* 编辑器用例含 briefcase 下载 + WebGL 初始化（旧应用预算教训），默认预算放大 */
  timeout: 120_000,

  /* 串行铁律：单 worker，禁文件内并行 */
  fullyParallel: false,

  forbidOnly: !!process.env.CI,

  /* 红即真红：不重试（brief 纪律） */
  retries: 0,

  workers: 1,

  reporter: 'list',

  use: {
    baseURL: externalBaseUrl || 'http://localhost:5300',
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    // Playwright actions default to no timeout (0). A missing/renamed control
    // then hangs until the whole-test budget, masking a fast, actionable
    // contract failure and stalling the whole file/chunk. 30s is above the
    // slowest observed UI action but bounded.
    actionTimeout: 30_000,
  },

  /* 视觉钉版基线（M5-T6，visual.spec.ts）：快照落 e2e/__screenshots__/
   * （测试目录旁，git 正常跟踪——luban-cad/.gitignore 的 *.png 有对应豁免行）；
   * 不带 {-projectname}{-platform} 后缀：本仓唯一 chromium 项目 + Windows 单机
   * 钉版（跨平台像素本就不可比，基线随平台重建）。 */
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',

  expect: {
    toHaveScreenshot: {
      /* 钉版红即真红（retries 0 同纪律）；仅禁动画防过渡态像素噪声。
       * 「逐像素」精确口径（T6 评审 M-3）：maxDiffPixelRatio 缺省 0=像素数
       * 零容差（任何 1 个差异像素即红）；但 per-pixel 色距 threshold 缺省
       * 0.2（YIQ）——非零色差在此容差内不判差，「零色差」不成立。 */
      animations: 'disabled',
    },
  },

  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'chromium',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: externalBaseUrl ? undefined : {
    command: 'corepack pnpm@10 dev',
    url: 'http://localhost:5300',
    // P2.6c2 F1：flag-on 环境进配置（不再靠人工 env/注释）。Playwright 的
    // webServer.env 与 process.env 合并后传给子进程；冷启动/CI 起的 dev server
    // 必带该变量（文档中心 B 区、B 视觉/性能/UI 入口断言的前提）。
    // P2.8：VITE_E2E_HOOKS=true 在源码 e2e dev server 挂载 window.__lubanE2E，
    // 替代 dev-only 的 /@id/ 动态导入；发布镜像需以 rebuild-web.ps1 -E2EHooks true
    // 构建测试镜像（生产/发布镜像缺省关闭该开关）。
    env: { VITE_B_MODEL_ENABLED: 'true', VITE_E2E_HOOKS: 'true' },
    // 常态开发态复用在场 dev server（M5-T5 口径）；CI 恒新起（T5 评审 M-5：
    // 切换冲刺后 CI 形态临近，陈旧 dev server 被静默复用会吃假绿——旧应用
    // apps/web 同口径 `!process.env.CI`）。复用的旧服务须自行以
    // VITE_B_MODEL_ENABLED=true 起（否则 flag-on 用例如实红，不是假绿）。
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
