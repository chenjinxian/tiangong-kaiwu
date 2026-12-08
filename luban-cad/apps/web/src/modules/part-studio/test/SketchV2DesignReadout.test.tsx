// src/modules/part-studio/test/SketchV2DesignReadout.test.tsx
//
// Default-off web sketch v2 read-only surface: entities/constraints summary,
// read-only marker, illegal-flag diagnostic, unavailable/invalid design error.
// No drag, no write affordance: the panel renders data only.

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
    const { container } = render(<SketchV2DesignReadout mode="off" />);
    expect(container.innerHTML).toBe('');
  });

  it('非法 VITE_SKETCH_V2_MODE → 可见 fail-closed 诊断（稳定码）', () => {
    render(
      <SketchV2DesignReadout
        mode="off"
        modeIssue="web-sketch-v2/invalid-mode @ VITE_SKETCH_V2_MODE"
      />,
    );
    const alert = screen.getByTestId('sketch-v2-mode-error');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent).toContain('web-sketch-v2/invalid-mode');
  });

  it('shadow/enforce + v2 design → 只读实体/约束汇总（可观测数据面）', () => {
    render(
      <SketchV2DesignReadout
        mode="shadow"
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
    expect(panel.textContent).toContain('草图 v2 设计（只读）');
    expect(panel.textContent).toContain('只读');
    expect(panel.textContent).toContain('2');
    // Read-only display: no interactive/drag affordance.
    expect(panel.querySelector('button')).toBeNull();
    expect(panel.querySelector('[draggable="true"]')).toBeNull();
  });

  it('design 不可用/非法 → 错误码可见（code @ path 原样）', () => {
    render(
      <SketchV2DesignReadout
        mode="enforce"
        error="sketch/not-authorized @ sketchDesign.code"
      />,
    );
    const alert = screen.getByTestId('sketch-v2-design-error');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.getAttribute('data-error')).toBe('sketch/not-authorized @ sketchDesign.code');
    expect(alert.textContent).toContain('sketch/not-authorized');
  });
});
