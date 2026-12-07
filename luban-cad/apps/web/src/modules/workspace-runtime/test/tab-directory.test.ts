// T1-AJ：fixture typed tab 目录 + PartStudioInfo legacy 只读适配。
// Assembly 永远 gated；damaged 可见不可开；无 documentToken 只留诊断；
// 不解析 UserLabel、不写回。

import { describe, expect, it } from 'vitest';
import {
  FIXTURE_DOCUMENT_LOCATOR,
  FIXTURE_DOCUMENT_REF,
  FIXTURE_TABS,
  createFixtureTabDirectory,
} from '../fixture.js';
import {
  adaptPartStudioInfoList,
  createLegacyPartStudioTabDirectory,
} from '../legacy-tabs.js';

describe('fixture TabDirectory', () => {
  it('fixture tabs 通过 shared 校验；Part Studio 可开、Assembly gated', () => {
    expect(FIXTURE_TABS.map((tab) => tab.tabType)).toEqual(['partStudio', 'assembly']);
    const partStudio = FIXTURE_TABS[0];
    const assembly = FIXTURE_TABS[1];
    expect(partStudio?.capabilities.canOpen).toBe(true);
    expect(partStudio?.capabilities.canWrite).toBe(false);
    expect(assembly?.capabilities.canOpen).toBe(false);
    expect(assembly?.capabilities.reason).toBe('not-implemented');
    expect(assembly?.health.state).toBe('ok');
  });

  it('listTabs(DocumentRef) 返回两项且零诊断；DocumentLocator 明确缺 token', async () => {
    const directory = createFixtureTabDirectory();
    const withToken = await directory.listTabs(FIXTURE_DOCUMENT_REF);
    expect(withToken.tabs.map((tab) => tab.tabId)).toEqual(
      FIXTURE_TABS.map((tab) => tab.tabId),
    );
    expect(withToken.diagnostics).toEqual([]);

    const locatorOnly = await directory.listTabs(FIXTURE_DOCUMENT_LOCATOR);
    expect(
      locatorOnly.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('workspace/document-token-missing');
  });

  it('resolveWorkspace：Part Studio resolved；Assembly gated；未知 not-found', async () => {
    const directory = createFixtureTabDirectory();
    const partStudio = await directory.resolveWorkspace(
      FIXTURE_DOCUMENT_REF,
      FIXTURE_TABS[0]?.tabId ?? '',
    );
    expect(partStudio.status).toBe('resolved');
    if (partStudio.status !== 'resolved') throw new Error('expected resolved');
    expect(partStudio.workspace.kind).toBe('partStudio');

    const assembly = await directory.resolveWorkspace(
      FIXTURE_DOCUMENT_REF,
      FIXTURE_TABS[1]?.tabId ?? '',
    );
    expect(assembly.status).toBe('gated');
    if (assembly.status === 'resolved') throw new Error('assembly must stay gated');
    expect(assembly.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'workspace/not-implemented',
    );

    const missing = await directory.resolveWorkspace(
      FIXTURE_DOCUMENT_REF,
      'lbid_missing_tab',
    );
    expect(missing.status).toBe('not-found');
  });
});

describe('adaptPartStudioInfoList（legacy 只读）', () => {
  it('映射 id/name/order/modelSet；canWrite 固定 false；不写 UserLabel/元数据', () => {
    const adapted = adaptPartStudioInfoList([
      {
        id: 'lbid_partstudio_0001',
        name: 'Part Studio 1',
        order: 3,
        defModelId: 'def-model-1',
        physModelId: 'phys-model-1',
      },
    ]);
    expect(adapted.diagnostics).toEqual([]);
    expect(adapted.tabs).toHaveLength(1);
    const tab = adapted.tabs[0];
    expect(tab?.tabId).toBe('lbid_partstudio_0001');
    expect(tab?.workspaceRef.workspaceId).toBe('lbid_partstudio_0001');
    expect(tab?.name).toBe('Part Studio 1');
    expect(tab?.order).toBe(3);
    expect(tab?.modelSet).toEqual({
      defModelId: 'def-model-1',
      physModelId: 'phys-model-1',
    });
    expect(tab?.capabilities.canWrite).toBe(false);
    expect(tab?.metadata).toBeUndefined();
  });

  it('非 opaque id fail-closed，不伪造 workspaceId', () => {
    const adapted = adaptPartStudioInfoList([
      {
        id: '42',
        name: 'Legacy numeric',
        order: 0,
        defModelId: 'def-model-1',
        physModelId: 'phys-model-1',
      },
    ]);
    expect(adapted.tabs).toEqual([]);
    expect(adapted.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'workspace/invalid-tab',
    );
  });

  it('physModelId="" -> damaged、可见不可开、reason=damaged', () => {
    const adapted = adaptPartStudioInfoList([
      {
        id: 'lbid_partstudio_damaged',
        name: 'Damaged',
        order: 0,
        defModelId: 'def-model-1',
        physModelId: '',
      },
    ]);
    const tab = adapted.tabs[0];
    expect(tab?.health.state).toBe('damaged');
    expect(tab?.health.reasons).toContain('workspace/tab-damaged');
    expect(tab?.capabilities.canOpen).toBe(false);
    expect(tab?.capabilities.canWrite).toBe(false);
    expect(tab?.capabilities.reason).toBe('damaged');
  });

  it('重复 order 只记诊断，不静默重排', () => {
    const adapted = adaptPartStudioInfoList([
      {
        id: 'lbid_partstudio_a',
        name: 'A',
        order: 0,
        defModelId: 'def-a',
        physModelId: 'phys-a',
      },
      {
        id: 'lbid_partstudio_b',
        name: 'B',
        order: 0,
        defModelId: 'def-b',
        physModelId: 'phys-b',
      },
    ]);
    expect(adapted.tabs.map((tab) => tab.order)).toEqual([0, 0]);
    expect(adapted.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'workspace/duplicate-tab-order',
    );
  });

  it('legacy directory 在 DocumentLocator 下返回缺 token 诊断，仍不建立 domain', async () => {
    const directory = createLegacyPartStudioTabDirectory([
      {
        id: 'lbid_partstudio_0002',
        name: 'Part Studio 2',
        order: 0,
        defModelId: 'def-model-2',
        physModelId: 'phys-model-2',
      },
    ]);
    const result = await directory.listTabs(FIXTURE_DOCUMENT_LOCATOR);
    expect(
      result.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('workspace/document-token-missing');
    expect(result.tabs).toHaveLength(1);
  });

  it('legacy directory 对 damaged tab resolve 为 damaged（不可开）', async () => {
    const directory = createLegacyPartStudioTabDirectory([
      {
        id: 'lbid_partstudio_broken',
        name: 'Broken',
        order: 0,
        defModelId: '',
        physModelId: '',
      },
    ]);
    const result = await directory.resolveWorkspace(
      FIXTURE_DOCUMENT_REF,
      'lbid_partstudio_broken',
    );
    expect(result.status).toBe('damaged');
  });
});
