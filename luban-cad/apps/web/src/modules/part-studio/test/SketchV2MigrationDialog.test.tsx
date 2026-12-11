// src/modules/part-studio/test/SketchV2MigrationDialog.test.tsx
//
// C4 Web HITL UI（默认 off）行为验收：mock 三个 additive migration RPC，
// 零真实请求 / 零真栈 / 零真实数据迁移。
//  1) 打开即只读 dry-run（getReport 一次；apply/verify 零调用）；
//  2) 分类计数/稳定草图 ID/原因/reportHash 呈现；
//  3) 显式确认前不可 apply；载荷精确 { reportHash, confirm:true, scope }；
//  4) recreate-only 仅显式选择，服务端零写语义原样呈现；
//  5) 提交中禁用重复点击/关闭；
//  6) base-stale → 手动重新 dry-run，不自动重试；
//  7) 逐项结果/错误呈现，不整批假成功；
//  8) verify 只读（同一 reportHash），不触发 apply；
//  9) 报告失败按稳定码本地化且原始错误可见；只读会话不能提交。

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type {
  SketchMigrationApplyResult,
  SketchMigrationApplySuccess,
  SketchMigrationReport,
  SketchMigrationReportCounts,
  SketchMigrationSketchReport,
  SketchMigrationVerifySuccess,
} from '@luban-cad/shared';
import { SketchV2MigrationDialog } from '../dialogs/SketchV2MigrationDialog.js';
import type { SketchV2MigrationTransport } from '../internal/sketch-v2-migration-ui.js';

const IMODEL_KEY = 'imodel-key-9';
const SESSION_ID = 'session-9';
const REPORT_HASH = `sha256:${'a'.repeat(64)}`;
const CURRENT_HASH = `sha256:${'b'.repeat(64)}`;

function counts(): SketchMigrationReportCounts {
  return {
    total: 4,
    mappable: 1,
    needsReview: 1,
    recreateOnly: 1,
    alreadyV2: 1,
    legacy: 3,
    blocked: 0,
    entities: 4,
    vertices: 0,
    constraints: 4,
    dimensions: 0,
    externalRefs: 0,
    regions: 0,
    unresolvedItems: 1,
  };
}

const MIGRATABLE_SKETCH: SketchMigrationSketchReport = {
  sketchElementId: 'sk-mappable',
  workspaceId: 'ws-1',
  workspaceKind: 'partStudio',
  paramsVersion: 1,
  classification: 'mappable',
  designResolution: 'mapped',
  reason: 'legacy-plane-default-xy',
  reselectRequired: false,
  commitAllowed: true,
  planeKind: 'explicit',
  counts: {
    entities: 1,
    vertices: 0,
    constraints: 1,
    dimensions: 0,
    externalRefs: 0,
    regions: 0,
    unresolved: 0,
    entitiesByKind: {},
    constraintsByKind: {},
  },
  items: [
    {
      itemKind: 'constraint',
      legacyKey: 7,
      resolution: 'ambiguous',
      reason: 'ambiguous-constraint',
      reselectRequired: true,
    },
  ],
};

function report(): SketchMigrationReport {
  return {
    reportVersion: 1,
    tool: 'sketch-v2-c4-migration',
    mode: 'dry-run',
    zeroWrite: true,
    reportId: 'rep-1',
    generatedAt: '2026-12-09T00:00:00.000Z',
    documentToken: 'doc-token',
    formatReady: true,
    documentStatus: 'ready',
    classification: 'mappable',
    counts: counts(),
    sketches: [
      MIGRATABLE_SKETCH,
      {
        ...MIGRATABLE_SKETCH,
        sketchElementId: 'sk-review',
        classification: 'needs-review',
        designResolution: 'legacy-unresolved',
        reason: 'unsupported-constraint',
        commitAllowed: false,
        items: [],
      },
      {
        ...MIGRATABLE_SKETCH,
        sketchElementId: 'sk-recreate',
        classification: 'recreate-only',
        designResolution: 'unsupported',
        reason: 'missing-geometry',
        commitAllowed: false,
        items: [],
      },
      {
        ...MIGRATABLE_SKETCH,
        sketchElementId: 'sk-v2',
        paramsVersion: 2,
        classification: 'already-v2',
        designResolution: 'already-v2',
        reason: 'already-v2',
        commitAllowed: false,
        items: [],
      },
    ],
    issues: [],
    reportHash: REPORT_HASH,
  };
}

function applySuccess(): SketchMigrationApplySuccess {
  return {
    ok: true,
    applied: true,
    alreadyMigrated: false,
    reportHash: REPORT_HASH,
    migrationId: 'mig_abc123',
    scope: 'mappable',
    sketches: [
      { sketchElementId: 'sk-mappable', classification: 'mappable', status: 'migrated' },
      {
        sketchElementId: 'sk-review',
        classification: 'needs-review',
        status: 'skipped-not-mappable',
        reason: 'needs-review',
      },
      { sketchElementId: 'sk-recreate', classification: 'recreate-only', status: 'recreate-only' },
      {
        sketchElementId: 'sk-v2',
        classification: 'already-v2',
        status: 'skipped-not-mappable',
      },
    ],
    verified: true,
    errors: [],
  };
}

function recreateOnlySuccess(): SketchMigrationApplySuccess {
  return {
    ok: true,
    applied: false,
    alreadyMigrated: false,
    reportHash: REPORT_HASH,
    migrationId: 'mig_recreate',
    scope: 'recreate-only',
    sketches: [
      { sketchElementId: 'sk-recreate', classification: 'recreate-only', status: 'recreate-only' },
    ],
    verified: true,
    errors: [],
  };
}

function verifySuccess(): SketchMigrationVerifySuccess {
  return {
    ok: true,
    verified: true,
    reportHash: REPORT_HASH,
    currentReportHash: CURRENT_HASH,
    migrationId: 'mig_abc123',
    checks: [
      { name: 'batch-evidence', ok: true },
      { name: 'design-hash', ok: false, detail: 'mismatch' },
    ],
    errors: [],
    sketches: [
      {
        sketchElementId: 'sk-mappable',
        classification: 'mappable',
        paramsVersion: 2,
        migrationIdMatches: true,
      },
    ],
    outputs: [],
  };
}

interface MockTransport {
  readonly getReport: ReturnType<typeof vi.fn>;
  readonly apply: ReturnType<typeof vi.fn>;
  readonly verify: ReturnType<typeof vi.fn>;
}

function makeTransport(): MockTransport {
  return {
    getReport: vi.fn(async () => ({ ok: true, report: report() })),
    apply: vi.fn(async () => applySuccess()),
    verify: vi.fn(async () => verifySuccess()),
  };
}

/** iTwinUI 禁用口径：button[disabled] 或 aria-disabled（美观禁用；同既有对话框测试）。 */
function isButtonDisabled(button: HTMLElement): boolean {
  return (button as HTMLButtonElement).disabled === true
    || button.getAttribute('aria-disabled') === 'true';
}

function renderDialog(
  transport: MockTransport,
  options: { readonly canApply?: boolean; readonly onClose?: () => void } = {},
): ReturnType<typeof render> {
  return render(
    <SketchV2MigrationDialog
      isOpen
      onClose={options.onClose ?? (() => undefined)}
      iModelKey={IMODEL_KEY}
      sessionId={SESSION_ID}
      canApply={options.canApply ?? true}
      transport={transport as unknown as SketchV2MigrationTransport}
    />,
  );
}

async function waitForReport(): Promise<void> {
  await screen.findByTestId('sketch-v2-migration-report');
}

describe('SketchV2MigrationDialog：只读 dry-run 与报告呈现', () => {
  it('打开即 getReport 一次；零 apply/verify；显示分类计数/稳定 ID/原因/reportHash', async () => {
    const transport = makeTransport();
    renderDialog(transport);
    await waitForReport();

    expect(transport.getReport).toHaveBeenCalledTimes(1);
    expect(transport.getReport).toHaveBeenCalledWith(IMODEL_KEY, SESSION_ID);
    expect(transport.apply).not.toHaveBeenCalled();
    expect(transport.verify).not.toHaveBeenCalled();

    expect(screen.getByTestId('sketch-v2-migration-count-total').textContent).toBe('4');
    expect(screen.getByTestId('sketch-v2-migration-count-mappable').textContent).toBe('1');
    expect(screen.getByTestId('sketch-v2-migration-count-needsReview').textContent).toBe('1');
    expect(screen.getByTestId('sketch-v2-migration-count-recreateOnly').textContent).toBe('1');
    expect(screen.getByTestId('sketch-v2-migration-count-alreadyV2').textContent).toBe('1');
    expect(screen.getByText(REPORT_HASH)).toBeDefined();
    expect(screen.getByText('sk-mappable')).toBeDefined();
    expect(screen.getByText('legacy-plane-default-xy')).toBeDefined();
    expect(screen.getByText('ambiguous-constraint')).toBeDefined();
    expect(
      screen.getAllByTestId('sketch-v2-migration-sketch')[0]?.getAttribute('data-sketch-id'),
    ).toBe('sk-mappable');
    expect(isButtonDisabled(screen.getByTestId('sketch-v2-migration-apply'))).toBe(true);
  });

  it('报告失败：稳定码本地化 + 原始错误/诊断可见；不自动重试', async () => {
    const transport = makeTransport();
    transport.getReport.mockResolvedValueOnce({
      ok: false,
      code: 'sketch/migration-disabled',
      error: 'gate off',
      diagnostics: ['SKETCH_V2_MIGRATION_RPC=off'],
    });
    renderDialog(transport);
    await screen.findByTestId('sketch-v2-migration-report-failure');

    expect(screen.getByText(/迁移 RPC 在当前后端默认关闭/)).toBeDefined();
    expect(screen.getByText(/gate off/)).toBeDefined();
    expect(screen.getByText(/SKETCH_V2_MIGRATION_RPC=off/)).toBeDefined();
    expect(transport.getReport).toHaveBeenCalledTimes(1);
    expect(transport.apply).not.toHaveBeenCalled();
  });
});

describe('SketchV2MigrationDialog：HITL 确认与精确载荷', () => {
  it('确认前不可 apply；确认后载荷精确 {reportHash, confirm:true, scope:"mappable"}', async () => {
    const user = userEvent.setup();
    const transport = makeTransport();
    renderDialog(transport);
    await waitForReport();

    const applyButton = screen.getByTestId('sketch-v2-migration-apply');
    expect(isButtonDisabled(applyButton)).toBe(true);

    await user.click(screen.getByRole('checkbox'));
    expect(isButtonDisabled(applyButton)).toBe(false);
    await user.click(applyButton);
    await waitFor(() => expect(transport.apply).toHaveBeenCalledTimes(1));
    expect(transport.apply).toHaveBeenCalledWith(
      IMODEL_KEY,
      { reportHash: REPORT_HASH, confirm: true, scope: 'mappable' },
      SESSION_ID,
    );

    await screen.findByTestId('sketch-v2-migration-apply-result');
    expect(screen.getByText(/本次已写入 1 张草图/)).toBeDefined();
    expect(screen.getByTestId('sketch-v2-migration-applied')).toBeDefined();
    expect(screen.getAllByTestId('sketch-v2-migration-apply-sketch')).toHaveLength(4);
    expect(screen.getAllByText(/已迁移/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/跳过（非 mappable）/)).toHaveLength(2);
  });

  it('recreate-only 仅显式选择：载荷携带该 scope，并呈现服务端零写语义', async () => {
    const user = userEvent.setup();
    const transport = makeTransport();
    transport.apply.mockResolvedValueOnce(recreateOnlySuccess());
    renderDialog(transport);
    await waitForReport();

    await user.click(screen.getByRole('checkbox'));
    await user.selectOptions(
      screen.getByRole('combobox', { name: '迁移范围' }),
      'recreate-only',
    );
    await user.click(screen.getByTestId('sketch-v2-migration-apply'));
    await waitFor(() => expect(transport.apply).toHaveBeenCalledTimes(1));
    expect(transport.apply).toHaveBeenCalledWith(
      IMODEL_KEY,
      { reportHash: REPORT_HASH, confirm: true, scope: 'recreate-only' },
      SESSION_ID,
    );

    await screen.findByTestId('sketch-v2-migration-recreate-only-ack');
    expect(screen.getByTestId('sketch-v2-migration-no-write')).toBeDefined();
    expect(screen.getByText(/未迁移任何草图/)).toBeDefined();
  });

  it('提交中禁用重复点击/关闭；apply 只发一次', async () => {
    const user = userEvent.setup();
    const transport = makeTransport();
    let resolveApply!: (result: SketchMigrationApplyResult) => void;
    const pending = new Promise<SketchMigrationApplyResult>((resolve) => {
      resolveApply = resolve;
    });
    transport.apply.mockReturnValueOnce(pending);
    const onClose = vi.fn();
    renderDialog(transport, { onClose });
    await waitForReport();

    await user.click(screen.getByRole('checkbox'));
    const applyButton = screen.getByTestId('sketch-v2-migration-apply');
    await user.click(applyButton);
    await waitFor(() => expect(isButtonDisabled(applyButton)).toBe(true));
    expect(applyButton.getAttribute('aria-busy')).toBe('true');
    expect(isButtonDisabled(screen.getByTestId('sketch-v2-migration-close'))).toBe(true);

    await user.click(applyButton);
    expect(transport.apply).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    resolveApply(applySuccess());
    await screen.findByTestId('sketch-v2-migration-apply-result');
    expect(transport.apply).toHaveBeenCalledTimes(1);
  });
});

describe('SketchV2MigrationDialog：失败/过期/逐项结果', () => {
  it('base-stale：提示手动重新 dry-run；提交保持禁用且不自动重试', async () => {
    const user = userEvent.setup();
    const transport = makeTransport();
    transport.apply.mockResolvedValueOnce({
      ok: false,
      code: 'sketch/base-stale',
      error: 'reportHash no longer matches',
    });
    renderDialog(transport);
    await waitForReport();

    await user.click(screen.getByRole('checkbox'));
    const applyButton = screen.getByTestId('sketch-v2-migration-apply');
    await user.click(applyButton);
    await screen.findByTestId('sketch-v2-migration-apply-failure');

    expect(screen.getAllByText(/sketch\/base-stale/).length).toBeGreaterThan(0);
    expect(screen.getByTestId('sketch-v2-migration-apply-stale')).toBeDefined();
    expect(isButtonDisabled(applyButton)).toBe(true);
    expect(transport.apply).toHaveBeenCalledTimes(1);

    // 无自动重试：等待一个事件循环后仍只有一次 apply。
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(transport.apply).toHaveBeenCalledTimes(1);

    // 手动重新 dry-run 后才允许再次提交。
    await user.click(screen.getByTestId('sketch-v2-migration-refresh'));
    await waitFor(() => expect(transport.getReport).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId('sketch-v2-migration-stale-hint')).toBeNull());
    expect(isButtonDisabled(applyButton)).toBe(true);
  });

  it('部分/逐项结果与错误全部呈现（不整批假成功）', async () => {
    const user = userEvent.setup();
    const transport = makeTransport();
    transport.apply.mockResolvedValueOnce({
      ...applySuccess(),
      verified: false,
      errors: ['post-commit verify warning'],
    });
    renderDialog(transport);
    await waitForReport();

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByTestId('sketch-v2-migration-apply'));
    await screen.findByTestId('sketch-v2-migration-apply-result');

    expect(screen.getByText(/post-commit verify warning/)).toBeDefined();
    expect(screen.getByTestId('sketch-v2-migration-result-verified').textContent).toContain(
      '未通过',
    );
    expect(screen.getAllByText(/recreate-only（零写）/).length).toBeGreaterThan(0);
  });
});

describe('SketchV2MigrationDialog：只读校验与只读会话', () => {
  it('verify 只读：载荷仅 {reportHash}，显示校验项/输出；不调用 apply', async () => {
    const user = userEvent.setup();
    const transport = makeTransport();
    renderDialog(transport);
    await waitForReport();

    await user.click(screen.getByTestId('sketch-v2-migration-verify'));
    await waitFor(() => expect(transport.verify).toHaveBeenCalledTimes(1));
    expect(transport.verify).toHaveBeenCalledWith(
      IMODEL_KEY,
      { reportHash: REPORT_HASH },
      SESSION_ID,
    );
    expect(transport.apply).not.toHaveBeenCalled();

    await screen.findByTestId('sketch-v2-migration-verify-result');
    expect(screen.getByText(/batch-evidence/)).toBeDefined();
    expect(screen.getByText(/design-hash/)).toBeDefined();
    expect(screen.getByTestId('sketch-v2-migration-verify-outputs')).toBeDefined();
    expect(screen.getByText(/没有已存在的输出记录/)).toBeDefined();
    expect(screen.getByText(CURRENT_HASH)).toBeDefined();
  });

  it('只读会话（canApply=false）：显示只读提示，确认后仍不能提交', async () => {
    const user = userEvent.setup();
    const transport = makeTransport();
    renderDialog(transport, { canApply: false });
    await waitForReport();

    expect(screen.getByTestId('sketch-v2-migration-readonly-hint')).toBeDefined();
    await user.click(screen.getByRole('checkbox'));
    expect(isButtonDisabled(screen.getByTestId('sketch-v2-migration-apply'))).toBe(true);
    expect(transport.apply).not.toHaveBeenCalled();
  });
});
