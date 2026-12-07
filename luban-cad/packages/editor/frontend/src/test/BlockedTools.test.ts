/**
 * N3 public-boundary tool tests (native-gate handoff 2026-12-06).
 *
 * - `ThickenSheets` is not exported from the module registered by
 *   `EditTools.initialize`, so it cannot be reached by key-in, tools.run or an
 *   Agent toolId catalog. `BLOCKED_EDIT_TOOL_IDS` records the forbidden id.
 * - `DeleteSubEntitiesTool` accepts edges only; face deletion is blocked-kernel.
 * - A rejected IPC call is rethrown with its stable code instead of becoming a
 *   silent undefined.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@itwin/core-frontend', () => ({
  AccuDraw: {},
  AccuDrawHintBuilder: class {},
  AngleDescription: class {},
  BeButtonEvent: class {},
  BeModifierKeys: { Control: 1 },
  CoordinateLockOverrides: {},
  CoordSource: { ElemSnap: 1 },
  CoreTools: { translate: (s: string) => s },
  DecorateContext: class {},
  DynamicsContext: class {},
  ElementSetTool: class {
    public agenda = { isEmpty: true, elements: [] as string[] };
    public iModel = { key: 'imodel-key' };
    public async onCleanup(): Promise<void> {}
  },
  EventHandled: { Yes: 1, No: 2 },
  FeatureOverrideProvider: class {},
  FeatureSymbology: { Overrides: class {} },
  GraphicBranch: class {},
  GraphicBranchOptions: class {},
  GraphicType: { Scene: 1, WorldOverlay: 2 },
  HitDetail: class {},
  IModelApp: { renderSystem: {}, viewManager: [], notifications: {} },
  IModelConnection: class {},
  InputSource: { Touch: 1 },
  LengthDescription: class { public constructor(..._args: unknown[]) {} },
  LocateResponse: class {},
  readElementGraphics: vi.fn(),
  RenderGraphicOwner: class {},
  SelectionMethod: {},
  SelectionSet: class {},
  TentativeOrAccuSnap: {},
  ToolAssistance: {},
  ToolAssistanceImage: {},
  ToolAssistanceInputMethod: {},
  ToolAssistanceInstruction: class {},
  ToolAssistanceSection: class {},
  Viewport: class {},
}));

vi.mock('../EditTool', () => ({
  EditTools: {
    translate: (s: string) => s,
    startCommand: vi.fn(async () => 'started'),
    finishCommand: vi.fn(async () => ''),
  },
}));
vi.mock('../EditToolIpc', () => ({
  solidModelingIpc: {
    deleteSubEntities: vi.fn(),
    isRedundantEdge: vi.fn(),
  },
}));
vi.mock('../CreateElementTool', () => ({ computeChordToleranceFromPoint: () => 0 }));

import { ITwinError } from '@itwin/core-bentley';
import { SubEntityType } from '@itwin/editor-common';
import * as SolidModelingTools from '../SolidModelingTools';
import { BLOCKED_EDIT_TOOL_IDS, DeleteSubEntitiesTool } from '../SolidModelingTools';
import { EditTools } from '../EditTool';
import { solidModelingIpc } from '../EditToolIpc';

interface ToolClass {
  toolId?: string;
}

/** Mirror ToolRegistry.registerModule's discovery rule: every exported class with a toolId. */
function registeredToolIds(moduleObj: Record<string, unknown>): string[] {
  const ids: string[] = [];
  for (const value of Object.values(moduleObj)) {
    if (typeof value !== 'function')
      continue;
    const toolId = (value as unknown as ToolClass).toolId;
    if (typeof toolId === 'string')
      ids.push(toolId);
  }
  return ids;
}

class TestDeleteSubEntitiesTool extends DeleteSubEntitiesTool {
  public wants(type: SubEntityType): boolean { return this.wantSubEntityType(type); }
  public maxHits(type: SubEntityType): number { return this.getMaximumSubEntityHits(type); }
  public async apply(ev: any, isAccept: boolean) { return this.applyAgendaOperation(ev, isAccept); }
}

beforeEach(() => {
  vi.clearAllMocks();
  (EditTools.startCommand as unknown as ReturnType<typeof vi.fn>).mockResolvedValue('started');
});

describe('ThickenSheets is not a registrable tool', () => {
  it('is absent from the registered SolidModelingTools module', () => {
    expect((SolidModelingTools as Record<string, unknown>).ThickenSheetElementsTool).toBeUndefined();
    expect(registeredToolIds(SolidModelingTools as unknown as Record<string, unknown>)).not.toContain('ThickenSheets');
  });

  it('is listed in BLOCKED_EDIT_TOOL_IDS for Agent catalog filters', () => {
    expect(BLOCKED_EDIT_TOOL_IDS).toContain('ThickenSheets');
    expect(BLOCKED_EDIT_TOOL_IDS).not.toContain('DeleteSubEntities');
  });
});

describe('DeleteSubEntitiesTool is edge-only', () => {
  it('accepts edges and rejects faces/vertices', () => {
    const tool = new TestDeleteSubEntitiesTool();
    expect(tool.wants(SubEntityType.Edge)).toBe(true);
    expect(tool.wants(SubEntityType.Face)).toBe(false);
    expect(tool.wants(SubEntityType.Vertex)).toBe(false);
    expect(tool.maxHits(SubEntityType.Edge)).toBe(1);
    expect(tool.maxHits(SubEntityType.Face)).toBe(0);
  });

  it('rethrows a blocked-kernel IPC rejection instead of returning undefined', async () => {
    const blocked = ITwinError.create({
      message: 'blocked-kernel: general delete-face has no proven cap/repair seed (ADR-MAP-10 S-K3)',
      iTwinErrorId: { scope: 'luban-editor', key: 'blocked-kernel' },
    });
    (solidModelingIpc.deleteSubEntities as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(blocked);

    const tool = new TestDeleteSubEntitiesTool();
    (tool as any).iModel = { key: 'imodel-key' };
    (tool as any).agenda = { isEmpty: false, elements: ['0x1'] };
    (tool as any)._acceptedSubEntities = [{ props: { type: SubEntityType.Edge, id: 3 } }];

    let rejected = false;
    try {
      await tool.apply({ viewport: {}, point: {} }, false);
    } catch (err: any) {
      rejected = true;
      expect(err?.iTwinErrorId?.key).toBe('blocked-kernel');
      expect(String(err?.message)).toMatch(/^blocked-kernel: /);
    }
    expect(rejected).toBe(true);
    expect(solidModelingIpc.deleteSubEntities).toHaveBeenCalledTimes(1);
  });
});
