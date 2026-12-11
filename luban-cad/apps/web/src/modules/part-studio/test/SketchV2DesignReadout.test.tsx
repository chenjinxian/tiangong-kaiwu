// src/modules/part-studio/test/SketchV2DesignReadout.test.tsx
//
// Default-off web sketch v2 read-only surface: entities/constraints summary,
// mode-following write status (R-SKETCH-24 gap 12), illegal-flag diagnostics,
// unavailable/invalid design error. No drag, no write affordance: the panel
// renders data only.

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SketchV2DesignReadout } from '../components/SketchV2DesignReadout.js';

const summary = {
  sketchId: `lbid_${'1'.repeat(32)}`,
  paramsVersion: 2 as const,
  sketchRevision: 3,
  designHash: `sha256:${'a'.repeat(64)}`,
  journalSeq: 41,
  entityCount: 2,
  entitiesByKind: { line: 1, circle: 1 },
  vertexCount: 3,
  constraintCount: 2,
  constraintsByKind: { horizontal: 1, dimension: 1 },
  externalRefCount: 0,
};

describe('SketchV2DesignReadout', () => {
  it('off 且无诊断/设计 → 不渲染（legacy 界面零变化）', () => {
    const { container } = render(<SketchV2DesignReadout mode="off" editorMode="off" />);
    expect(container.innerHTML).toBe('');
  });

  it('非法 VITE_SKETCH_V2_MODE → 可见 fail-closed 诊断（稳定码）', () => {
    render(
      <SketchV2DesignReadout
        mode="off"
        editorMode="off"
        modeIssue="web-sketch-v2/invalid-mode @ VITE_SKETCH_V2_MODE"
      />,
    );
    const alert = screen.getByTestId('sketch-v2-mode-error');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent).toContain('web-sketch-v2/invalid-mode');
  });

  it('shadow 设计 + editor off → 读数 + read-only 状态（可观测数据面）', () => {
    render(
      <SketchV2DesignReadout
        mode="shadow"
        editorMode="off"
        design={{ summary }}
      />,
    );
    const panel = screen.getByTestId('sketch-v2-design-readout');
    expect(panel.getAttribute('data-mode')).toBe('shadow');
    expect(panel.getAttribute('data-sketch-id')).toBe(summary.sketchId);
    expect(panel.getAttribute('data-sketch-revision')).toBe('3');
    expect(panel.getAttribute('data-design-hash')).toBe(summary.designHash);
    expect(panel.getAttribute('data-journal-seq')).toBe('41');
    expect(panel.getAttribute('data-entity-count')).toBe('2');
    expect(panel.getAttribute('data-vertex-count')).toBe('3');
    expect(panel.getAttribute('data-constraint-count')).toBe('2');
    expect(panel.getAttribute('data-entities-by-kind')).toBe('circle:1,line:1');
    expect(panel.getAttribute('data-constraints-by-kind')).toBe('dimension:1,horizontal:1');
    expect(panel.textContent).toContain('草图 v2 设计');
    expect(panel.textContent).toContain('2');
    // R-SKETCH-24 gap 12：状态跟随 editor 模式。
    const status = screen.getByTestId('sketch-v2-write-status');
    expect(status.getAttribute('data-write-status')).toBe('read-only');
    expect(status.textContent).toContain('只读：v2 草图写入未启用');
    // Read-only display: no interactive/drag affordance.
    expect(panel.querySelector('button')).toBeNull();
    expect(panel.querySelector('[draggable="true"]')).toBeNull();
  });

  it('shadow + editor shadow → shadow 状态（校验但不写入）', () => {
    render(
      <SketchV2DesignReadout mode="shadow" editorMode="shadow" design={{ summary }} />,
    );
    const status = screen.getByTestId('sketch-v2-write-status');
    expect(status.getAttribute('data-write-status')).toBe('shadow');
    expect(status.textContent).toContain('影子模式');
  });

  it('enforce + editor enforce + 设计就绪 → writes-enabled（不再宣称只读）', () => {
    render(
      <SketchV2DesignReadout mode="enforce" editorMode="enforce" design={{ summary }} />,
    );
    const readout = screen.getByTestId('sketch-v2-readout');
    expect(readout.getAttribute('data-editor-mode')).toBe('enforce');
    expect(readout.getAttribute('data-write-status')).toBe('writes-enabled');
    const status = screen.getByTestId('sketch-v2-write-status');
    expect(status.getAttribute('data-write-status')).toBe('writes-enabled');
    expect(status.textContent).toContain('本构建已启用写入');
    expect(status.textContent).toContain('非产品启用声明');
    expect(status.textContent).not.toContain('只读：v2 草图写入未启用');
  });

  it('非法 VITE_SKETCH_V2_EDITOR → blocked 状态 + 可见稳定诊断', () => {
    render(
      <SketchV2DesignReadout
        mode="enforce"
        editorMode="off"
        editorModeIssue="web-sketch-v2-editor/invalid-mode @ VITE_SKETCH_V2_EDITOR"
        design={{ summary }}
      />,
    );
    const alert = screen.getByTestId('sketch-v2-editor-mode-error');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent).toContain('web-sketch-v2-editor/invalid-mode');
    const status = screen.getByTestId('sketch-v2-write-status');
    expect(status.getAttribute('data-write-status')).toBe('blocked');
    expect(status.textContent).toContain('v2 写入已阻断');
  });

  it('editor enforce 但设计不可用 → blocked 状态（不假装可写）', () => {
    render(
      <SketchV2DesignReadout
        mode="enforce"
        editorMode="enforce"
        error="sketch/not-authorized @ sketchDesign.code"
      />,
    );
    const alert = screen.getByTestId('sketch-v2-design-error');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.getAttribute('data-error')).toBe('sketch/not-authorized @ sketchDesign.code');
    expect(alert.textContent).toContain('sketch/not-authorized');
    const status = screen.getByTestId('sketch-v2-write-status');
    expect(status.getAttribute('data-write-status')).toBe('blocked');
  });

  it('v2 off + editor 非法 → 只显示 editor 诊断，不渲染写入状态行', () => {
    render(
      <SketchV2DesignReadout
        mode="off"
        editorMode="off"
        editorModeIssue="web-sketch-v2-editor/invalid-mode @ VITE_SKETCH_V2_EDITOR"
      />,
    );
    expect(screen.getByTestId('sketch-v2-editor-mode-error')).toBeTruthy();
    expect(screen.queryByTestId('sketch-v2-write-status')).toBeNull();
  });
});
