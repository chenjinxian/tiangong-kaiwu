// T1-AJ：受控沙箱页 —— flags off 不渲染；Assembly tab 只显示 gated；
// 沙箱 Part Studio host 不连接/不写；fixture 选择只进 session store。

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { readWorkspaceRuntimeFlags } from '../flags.js';
import { WorkspaceRuntimePreviewPage } from '../WorkspaceRuntimePreviewPage.js';

describe('WorkspaceRuntimePreviewPage', () => {
  it('flags off：不渲染 tab / 不创建 host', () => {
    render(
      <WorkspaceRuntimePreviewPage flags={readWorkspaceRuntimeFlags({})} />,
    );
    expect(screen.getByTestId('workspace-runtime-preview')).toBeTruthy();
    expect(screen.getByTestId('workspace-runtime-disabled')).toBeTruthy();
    expect(screen.queryByTestId('workspace-tab-partStudio')).toBeNull();
    expect(screen.queryByTestId('workspace-tab-assembly')).toBeNull();
    expect(screen.queryByTestId('part-studio-host')).toBeNull();
  });

  it('typed tabs dual + session host off：显示 gated Assembly，不创建 host', () => {
    render(
      <WorkspaceRuntimePreviewPage
        flags={readWorkspaceRuntimeFlags({ VITE_TYPED_TABS_MODE: 'dual' })}
      />,
    );
    fireEvent.click(screen.getByTestId('workspace-tab-assembly'));
    expect(screen.getByTestId('assembly-gated').textContent).toContain(
      'not implemented',
    );
    expect(screen.queryByTestId('part-studio-host')).toBeNull();

    fireEvent.click(screen.getByTestId('workspace-tab-partStudio'));
    expect(screen.queryByTestId('part-studio-host')).toBeNull();
    expect(screen.getByTestId('workspace-runtime-host-disabled')).toBeTruthy();
  });

  it('session host shadow：fixture Part Studio host 激活；fixture 选择 session-only', () => {
    render(
      <WorkspaceRuntimePreviewPage
        flags={readWorkspaceRuntimeFlags({
          VITE_TYPED_TABS_MODE: 'dual',
          VITE_SESSION_HOST_MODE: 'shadow',
          VITE_SELECTION_REF_MODE: 'shadow',
        })}
      />,
    );
    fireEvent.click(screen.getByTestId('workspace-tab-partStudio'));
    expect(screen.getByTestId('part-studio-host')).toBeTruthy();
    expect(screen.getByTestId('part-studio-host').textContent).toContain(
      'active',
    );

    fireEvent.click(screen.getByTestId('apply-fixture-selection'));
    const status = screen.getByTestId('selection-status');
    expect(status.textContent).toContain('resolved');
    expect(status.textContent).toContain('persistable');
    expect(status.textContent).toContain('false');
  });
});
