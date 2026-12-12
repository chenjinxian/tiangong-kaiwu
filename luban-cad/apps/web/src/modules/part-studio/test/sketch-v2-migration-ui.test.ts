// src/modules/part-studio/test/sketch-v2-migration-ui.test.ts
//
// C4 Web HITL UI 的纯逻辑层（无 React/无 RPC）：
//  1) 构建期门 `VITE_SKETCH_V2_MIGRATION_UI`：off|enforce，缺省/非法=off，
//     非法值产出稳定诊断；
//  2) 单对话框状态机：报告/确认/提交/校验/过期（base-stale）转换；
//  3) apply 提交门与 scope 候选计数；错误码 → i18n 键映射。
// 组件行为（mock RPC）见 SketchV2MigrationDialog.test.tsx。

import { describe, expect, it } from 'vitest';
import type {
  SketchMigrationReport,
  SketchMigrationReportCounts,
  SketchMigrationSketchReport,
} from '@luban-cad/shared';
import {
  canSubmitSketchV2Migration,
  initialSketchV2MigrationUiState,
  isSketchV2MigrationBusy,
  resolveSketchV2MigrationUiMode,
  sketchMigrationErrorKey,
  sketchMigrationScopeCount,
  sketchV2MigrationFailureFromError,
  sketchV2MigrationUiReducer,
  type SketchV2MigrationUiState,
} from '../internal/sketch-v2-migration-ui.js';

const REPORT_HASH = `sha256:${'a'.repeat(64)}`;

function counts(overrides: Partial<SketchMigrationReportCounts> = {}): SketchMigrationReportCounts {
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
    unresolvedItems: 0,
    ...overrides,
  };
}

function sketch(
  id: string,
  classification: SketchMigrationSketchReport['classification'],
): SketchMigrationSketchReport {
  return {
    sketchElementId: id,
    workspaceId: 'ws-1',
    workspaceKind: 'partStudio',
    paramsVersion: classification === 'already-v2' ? 2 : 1,
    classification,
    designResolution: classification === 'already-v2' ? 'already-v2' : 'mapped',
    reselectRequired: false,
    commitAllowed: classification === 'mappable',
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
    items: [],
  };
}

function report(overrides: Partial<SketchMigrationReport> = {}): SketchMigrationReport {
  const c = overrides.counts ?? counts();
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
    counts: c,
    sketches: [
      sketch('sk-mappable', 'mappable'),
      sketch('sk-review', 'needs-review'),
      sketch('sk-recreate', 'recreate-only'),
      sketch('sk-v2', 'already-v2'),
    ].slice(0, c.total),
    issues: [],
    reportHash: REPORT_HASH,
    ...overrides,
  };
}

function withReport(overrides: Partial<SketchMigrationReport> = {}): SketchV2MigrationUiState {
  return sketchV2MigrationUiReducer(initialSketchV2MigrationUiState, {
    type: 'reportSuccess',
    report: report(overrides),
  });
}

describe('VITE_SKETCH_V2_MIGRATION_UI（固定 off）', () => {
  it('不带参数/缺省/空串 → off（固定产品路线），无诊断', () => {
    expect(resolveSketchV2MigrationUiMode()).toEqual({ mode: 'off' });
    expect(resolveSketchV2MigrationUiMode(undefined)).toEqual({ mode: 'off' });
    expect(resolveSketchV2MigrationUiMode('')).toEqual({ mode: 'off' });
    expect(resolveSketchV2MigrationUiMode('   ')).toEqual({ mode: 'off' });
  });

  it('off|enforce（trim + 大小写不敏感）', () => {
    expect(resolveSketchV2MigrationUiMode('off')).toEqual({ mode: 'off' });
    expect(resolveSketchV2MigrationUiMode('enforce')).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2MigrationUiMode(' ENFORCE ')).toEqual({ mode: 'enforce' });
  });

  it('非法值 fail-closed 到 off 并给出稳定诊断（path/code）', () => {
    const resolved = resolveSketchV2MigrationUiMode('on');
    expect(resolved.mode).toBe('off');
    expect(resolved.issue?.code).toBe('web-sketch-v2-migration/invalid-mode');
    expect(resolved.issue?.path).toBe('VITE_SKETCH_V2_MIGRATION_UI');
    expect(resolved.issue?.message).toContain('"on"');
  });
});

describe('迁移对话框状态机', () => {
  it('report success 清空确认/scope 回到 mappable/无 stale', () => {
    const state = withReport();
    expect(state.reportStatus).toBe('ready');
    expect(state.report?.reportHash).toBe(REPORT_HASH);
    expect(state.confirmed).toBe(false);
    expect(state.scope).toBe('mappable');
    expect(state.reportStale).toBe(false);
    expect(state.applyStatus).toBe('idle');
    expect(state.verifyStatus).toBe('idle');
  });

  it('确认只在 ready 报告上生效；提交中冻结', () => {
    const idle = sketchV2MigrationUiReducer(initialSketchV2MigrationUiState, {
      type: 'setConfirmed',
      confirmed: true,
    });
    expect(idle.confirmed).toBe(false);

    let state = sketchV2MigrationUiReducer(withReport(), {
      type: 'setConfirmed',
      confirmed: true,
    });
    expect(state.confirmed).toBe(true);

    state = sketchV2MigrationUiReducer(state, { type: 'applyStart' });
    expect(state.applyStatus).toBe('submitting');
    state = sketchV2MigrationUiReducer(state, {
      type: 'setConfirmed',
      confirmed: false,
    });
    expect(state.confirmed).toBe(true);
    state = sketchV2MigrationUiReducer(state, { type: 'setScope', scope: 'recreate-only' });
    expect(state.scope).toBe('mappable');
  });

  it('applyStart 未确认/无报告/stale 时不进入提交', () => {
    const ready = withReport();
    expect(sketchV2MigrationUiReducer(ready, { type: 'applyStart' }).applyStatus).toBe('idle');
    const confirmed = { ...ready, confirmed: true };
    expect(sketchV2MigrationUiReducer(confirmed, { type: 'applyStart' }).applyStatus).toBe('submitting');
    const stale = { ...confirmed, reportStale: true };
    expect(sketchV2MigrationUiReducer(stale, { type: 'applyStart' }).applyStatus).toBe('idle');
  });

  it('apply success → stale + 清确认（同一 reportHash 不再可提交）', () => {
    let state = { ...withReport(), confirmed: true };
    state = sketchV2MigrationUiReducer(state, { type: 'applyStart' });
    state = sketchV2MigrationUiReducer(state, {
      type: 'applySuccess',
      result: {
        ok: true,
        applied: true,
        alreadyMigrated: false,
        reportHash: REPORT_HASH,
        migrationId: 'mig_1',
        scope: 'mappable',
        sketches: [],
        verified: true,
        errors: [],
      },
    });
    expect(state.applyStatus).toBe('success');
    expect(state.reportStale).toBe(true);
    expect(state.confirmed).toBe(false);
    expect(canSubmitSketchV2Migration({ ...state, confirmed: true }, true)).toBe(false);
  });

  it('base-stale 失败 → stale + 清确认；其它失败保留确认可人工重试', () => {
    const base = { ...withReport(), confirmed: true, applyStatus: 'submitting' as const };
    const stale = sketchV2MigrationUiReducer(base, {
      type: 'applyFailure',
      failure: { ok: false, code: 'sketch/base-stale', error: 'hash mismatch' },
    });
    expect(stale.applyStatus).toBe('error');
    expect(stale.reportStale).toBe(true);
    expect(stale.confirmed).toBe(false);

    const lease = sketchV2MigrationUiReducer(base, {
      type: 'applyFailure',
      failure: { ok: false, code: 'sketch/lease-required', error: 'no lease' },
    });
    expect(lease.applyStatus).toBe('error');
    expect(lease.reportStale).toBe(false);
    expect(lease.confirmed).toBe(true);
  });

  it('verify 与 apply 解耦：只读动作不改报告/确认/提交态', () => {
    const ready = { ...withReport(), confirmed: true };
    let state = sketchV2MigrationUiReducer(ready, { type: 'verifyStart' });
    expect(state.verifyStatus).toBe('loading');
    expect(state.applyStatus).toBe('idle');
    expect(state.confirmed).toBe(true);
    state = sketchV2MigrationUiReducer(state, {
      type: 'verifySuccess',
      result: {
        ok: true,
        verified: true,
        reportHash: REPORT_HASH,
        currentReportHash: REPORT_HASH,
        migrationId: 'mig_1',
        checks: [],
        errors: [],
        sketches: [],
        outputs: [],
      },
    });
    expect(state.verifyStatus).toBe('success');
    expect(state.applyStatus).toBe('idle');
    expect(state.reportStale).toBe(false);
  });

  it('提交中拒绝刷新报告', () => {
    const submitting = { ...withReport(), confirmed: true, applyStatus: 'submitting' as const };
    expect(sketchV2MigrationUiReducer(submitting, { type: 'requestReport' })).toBe(submitting);
  });

  it('report failure 复位为 error；reset 清全部派生态', () => {
    const failed = sketchV2MigrationUiReducer(withReport(), {
      type: 'reportFailure',
      failure: { ok: false, code: 'sketch/migration-disabled', error: 'off' },
    });
    expect(failed.reportStatus).toBe('error');
    expect(failed.report).toBeUndefined();
    expect(failed.reportFailure?.code).toBe('sketch/migration-disabled');
    expect(sketchV2MigrationUiReducer(failed, { type: 'reset' })).toEqual(
      initialSketchV2MigrationUiState,
    );
  });
});

describe('apply 提交门/scope 计数', () => {
  it('需 canApply + ready + confirmed + 候选 > 0 + formatReady', () => {
    const ready = withReport();
    expect(canSubmitSketchV2Migration(ready, true)).toBe(false); // 未确认
    const confirmed = { ...ready, confirmed: true };
    expect(canSubmitSketchV2Migration(confirmed, false)).toBe(false); // 只读
    expect(canSubmitSketchV2Migration(confirmed, true)).toBe(true);

    const noMappable = withReportCounts({ mappable: 0 });
    expect(canSubmitSketchV2Migration({ ...noMappable, confirmed: true }, true)).toBe(false);

    const notReady = withReport({ formatReady: false });
    expect(canSubmitSketchV2Migration({ ...notReady, confirmed: true }, true)).toBe(false);

    // 只读校验在途时不并发提交。
    expect(
      canSubmitSketchV2Migration(
        { ...confirmed, verifyStatus: 'loading' },
        true,
      ),
    ).toBe(false);
    // recreate-only 是零写确认，不要求 formatReady；但仍需该 scope 有候选。
    const recreateReady = withReport({ formatReady: false, counts: counts({ recreateOnly: 2 }) });
    expect(
      canSubmitSketchV2Migration(
        { ...recreateReady, confirmed: true, scope: 'recreate-only' },
        true,
      ),
    ).toBe(true);
  });

  it('scope 计数取自报告分类计数；busy 覆盖提交/校验', () => {
    const r = report();
    expect(sketchMigrationScopeCount(r, 'mappable')).toBe(1);
    expect(sketchMigrationScopeCount(r, 'recreate-only')).toBe(1);
    expect(isSketchV2MigrationBusy(withReport())).toBe(false);
    expect(isSketchV2MigrationBusy({ ...withReport(), applyStatus: 'submitting' })).toBe(true);
    expect(isSketchV2MigrationBusy({ ...withReport(), verifyStatus: 'loading' })).toBe(true);
  });
});

function withReportCounts(overrides: Partial<SketchMigrationReportCounts>): SketchV2MigrationUiState {
  const c = counts(overrides);
  return sketchV2MigrationUiReducer(initialSketchV2MigrationUiState, {
    type: 'reportSuccess',
    report: report({ counts: c, sketches: [] }),
  });
}

describe('错误码本地化与失败形状', () => {
  it('全部稳定 sketch/* 码都有专属键；未知码回落 unknown', () => {
    expect(sketchMigrationErrorKey('sketch/migration-disabled')).toBe(
      'partStudio.sketchMigration.errors.disabled',
    );
    expect(sketchMigrationErrorKey('sketch/not-authorized')).toContain('notAuthorized');
    expect(sketchMigrationErrorKey('sketch/lease-required')).toContain('leaseRequired');
    expect(sketchMigrationErrorKey('sketch/invalid-request')).toContain('invalidRequest');
    expect(sketchMigrationErrorKey('sketch/format-unavailable')).toContain('formatUnavailable');
    expect(sketchMigrationErrorKey('sketch/migration-required')).toContain('migrationRequired');
    expect(sketchMigrationErrorKey('sketch/base-stale')).toContain('baseStale');
    expect(sketchMigrationErrorKey('sketch/invalid-design')).toContain('invalidDesign');
    expect(sketchMigrationErrorKey('sketch/internal')).toContain('internal');
    expect(sketchMigrationErrorKey('future/code')).toBe(
      'partStudio.sketchMigration.errors.unknown',
    );
  });

  it('传输异常 → sketch/internal 稳定失败（保留 message）', () => {
    expect(sketchV2MigrationFailureFromError(new Error('socket closed'))).toEqual({
      ok: false,
      code: 'sketch/internal',
      error: 'socket closed',
    });
    expect(sketchV2MigrationFailureFromError('boom').error).toBe('boom');
  });
});
