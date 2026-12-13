// src/modules/part-studio/test/capabilities.test.ts
//
// M3 Task 2（brief Step 1）：能力注册表——完整 UI 面的落地机制（spec §5）：
//  1) 初始 gated 集合精确等于 spec §5 钉死的 12 项（材料/外观与曲面/曲线
//     各拆两条注册，共 14 个 toolId）；T5 起画布右键「显示依赖项…」登记
//     dependencies（依赖项查看器无后端面，gated 引导），集合扩至 15；
//  2) isGated：gated 项为 true；full 项与未登记项为 false（完整 UI 面——
//     未登记默认 full，只有显式 gated 才走能力引导）；
//  3) CAPABILITY_GUIDANCE：每个 gated 工具都有引导文案 i18n 键
//     （titleKey/messageKey 成对、非空、挂 partStudio.capabilities.<id> 前缀）；
//  4) 不变式：GUIDANCE 的键集 === gated 键集（引导与门严格同步，翻转
//     gated→full 时数据变更即自洽）。
//
// 定位：纯注册表枚举断言（无组件/RPC），钉死后续 ribbon（T4）/能力
// 引导对话框（T5+）消费的契约面。

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  CAPABILITY_GUIDANCE,
  CAPABILITY_SCOPE_NOTES,
  TOOL_CAPABILITIES,
  capabilityScopeNoteOf,
  isGated,
} from '../internal/capabilities.js';
import { SKETCH_V2_DISABLED_COMMANDS } from '../internal/sketch-v2-disabled-commands.js';

/** 当前 gated 键集：spec §5 初始集合（材料/外观、曲面/曲线各两条）+ T5 dependencies
 * + T7 汉堡文档菜单五项 + M4-T8 D3 特征段头三钮 + B5 曲线阵列 + W1.2b 十项
 * + 草图文本/圆锥曲线/飞菜单变体 + 2026-11-13 live 工具栏项 + 右键菜单三项
 * + W26 面混合 + ADR-FT-08 S3 逐命令残项六项（Offset/Fillet/Bezier/Use/
 * InsertDxf/Construction）。Midline/Transform 于 S4b Stage-2（2026-12-13）
 * 启用为 full（入口可运行产品 E2/E3；v1-equivalent/translation-only caveat
 * 仍见 scope notes）；v1.81 对称约束、AX-01 拔模、
 * ADR-0022 S2 槽、ADR-0006 切片 A 孔已翻 full；当前共 60。
 * R2（2026-12-12）：剪贴板复制/粘贴无 ribbon 消费方，不登记
 * TOOL_CAPABILITIES，改由能力账本 EXTRA_CAPABILITIES 逐命令登记。 */
const EXPECTED_GATED_IDS = [
  'rib', // 筋（2026-11-02 Onshape 工具栏补齐）
  'thread', // 外部螺纹
  'sheetMetal', // 钣金系
  'frames', // 框架系
  'surfaces', // 曲面系
  'curves', // 曲线系
  'render', // 渲染
  'drawing', // 工程图
  'material', // 材料
  'appearance', // 外观
  'notifications', // 通知
  'print', // 打印
  'assemblyEdit', // 装配体编辑
  'dependencies', // 依赖项查看（T5 画布右键「显示依赖项…」登记）
  'moveDocument', // 移至…（T7 汉堡菜单）
  'restoreWorkspace', // 还原已删除的工作区…（T7 汉堡菜单）
  'copyWorkspace', // 复制工作区…（T7 汉堡菜单）
  'updateWorkspace', // 更新工作区…（T7 汉堡菜单）
  'workspaceProperties', // 工作区属性…（T7 汉堡菜单）
  'insertElement', // 插入元素（M4-T8 D3 特征段头钮）
  'pauseRebuild', // 暂停重建（M4-T8 D3 特征段头钮）
  'featureHistory', // 特征历史（M4-T8 D3 特征段头钮）
  'curvePattern', // 曲线阵列（B5：无工具/后端面——首版 pattern 仅 PART 级线性/圆周）
  'faceBlend', // 面混合（W26：圆角族变体无工具/后端通道——诚实引导，不静默 no-op）
  'deleteBodies', // 删除零件（W1.2b：无后端 FeatureOp）
  'deleteFace', // 删除面（W1.2b：内核 DeleteSubEntity 0 回包）
  'replaceFace', // 替换面（W1.2b：editor IPC 未暴露）
  'thicken', // 加厚（W1.2b：无实体 FeatureOp/曲面体管道）
  'wrap', // 包覆（W1.2b 续审计：无工具/后端面）
  'decal', // 印花（W1.2b 续审计：非几何显示特征，无工具面）
  'modifyFillet', // 修改圆角（W1.2b 续审计：无工具/后端面）
  'userFeatures', // 添加自定义特征（W1.2b 续审计：FeatureScript 不在本版本）
  'sketchText', // 草图文本（2026-11-13：占位改 gated；字体轮廓引擎/新实体类型未实现）
  'sketchConic', // 草图圆锥曲线（2026-11-13：占位改 gated；conic 实体/求解器未实现）
  // ADR-FT-08 S3：v2 写路径未实现（S4），入口禁用/引导。
  'sketchSlot',
  'sketchChamfer',
  'sketchPierce',
  // ADR-FT-08 S3 逐命令残项（R2，2026-12-12）：有真实 ribbon 入口、v1 逻辑
  // 存在但 v2 写路径未实现（S4），产品入口在 disabled set 中 fail-closed；
  // 独立 capability 键供账本/引导消费（账本按 partial + “v2 write path (S4)”）。
  'sketchOffset',
  'sketchFillet',
  'sketchBezier',
  'sketchUse',
  'sketchInsertDxf',
  'sketchConstruction',
  // 2026-11-13 live 飞菜单盘点（136-flyout-*）八项变体。
  'sketchEllipse',
  'sketchEllipseArc',
  'sketchSplineControlPoints',
  'sketchIntersection',
  'sketchInsertImage',
  // 2026-11-13 工具栏 live 全量对拍：约束飞菜单补全 14 变体（六项 gated；
  // S2 UI 2026-11-21 起穿透 sketchPierce 已翻 full）。
  'sketchNormal',
  'sketchCurvature',
  'sketchFlow',
  // 平面▾ 飞菜单的装配/参考工具。
  'mateConnector',
  'derived',
  'variable',
  'queryVariable',
  'compositePart',
  'tag',
  // 2026-11-13 右键菜单状态对齐（live context-menus-20261113）。
  'selectionFilters',
  'createSelection',
  'selectOther',
] as const;

describe('TOOL_CAPABILITIES 初始 gated 集合（spec §5）', () => {
  it('gated 键集精确等于 spec 钉死集合（14）+ T5 dependencies + T7 五项 + M4-T8 三项 + B5 curvePattern + W1.2b 十项 + 草图文本/圆锥曲线 + 飞菜单变体（倒角/同心/穿透等已翻 full）+ 2026-11-13 live 工具栏项 + moveFace/transform/splitPart 已翻 full + 右键菜单三项（选择过滤/创建选定内容/选择其他）+ W26 面混合 + S3 逐命令残项六项（v1.81 对称、AX-01 拔模；S4b Stage-2 Midline/Transform 启用后共 60，不多不少）', () => {
    const gatedIds = Object.keys(TOOL_CAPABILITIES)
      .filter((id) => TOOL_CAPABILITIES[id] === 'gated')
      .sort();
    expect(gatedIds).toEqual([...EXPECTED_GATED_IDS].sort());
  });

  it('注册值只取 full | gated 二值', () => {
    for (const capability of Object.values(TOOL_CAPABILITIES)) {
      expect(['full', 'gated']).toContain(capability);
    }
  });
});

// S4b Stage-2（2026-12-13，本分支）：仅为运行产品 E2/E3 启用入口；Midline
// 仍为 v1-equivalent、Transform 仍为 translation-only，账本记 partial 而非
// full parity。其余未接 v2 写路径的命令必须继续 fail-closed。
describe('S4b Stage-2 入口启用（Midline / Transform）', () => {
  it('两个命令已从 v2 disabled set 移除，其余禁用命令保持 fail-closed', () => {
    expect(SKETCH_V2_DISABLED_COMMANDS.has('Sketch.Midline')).toBe(false);
    expect(SKETCH_V2_DISABLED_COMMANDS.has('sketchTransform')).toBe(false);
    expect(SKETCH_V2_DISABLED_COMMANDS.size).toBe(16);
    for (const id of [
      'Sketch.Offset',
      'Sketch.Slot',
      'Sketch.Fillet',
      'Sketch.Chamfer',
      'Sketch.Constraint.Pierce',
      'Sketch.Bezier',
      'sketchUse',
      'sketchInsertDxf',
      'sketchConstruction',
      'sketchCopy',
      'sketchPaste',
    ]) {
      expect(SKETCH_V2_DISABLED_COMMANDS.has(id), `${id} 必须保持禁用`).toBe(true);
    }
  });

  it('能力档位为 full，无 gated 引导，并有作用域注记', () => {
    expect(TOOL_CAPABILITIES.sketchMidline).toBe('full');
    expect(TOOL_CAPABILITIES.sketchTransform).toBe('full');
    expect(isGated('sketchMidline')).toBe(false);
    expect(isGated('sketchTransform')).toBe(false);
    expect(CAPABILITY_GUIDANCE.sketchMidline).toBeUndefined();
    expect(CAPABILITY_GUIDANCE.sketchTransform).toBeUndefined();
    expect(capabilityScopeNoteOf('sketchMidline')).toBeDefined();
    expect(capabilityScopeNoteOf('sketchTransform')).toBeDefined();
    // 同族其余未启用项仍 gated。
    expect(isGated('sketchOffset')).toBe(true);
    expect(isGated('sketchFillet')).toBe(true);
    expect(isGated('sketchBezier')).toBe(true);
    expect(isGated('sketchUse')).toBe(true);
    expect(isGated('sketchInsertDxf')).toBe(true);
    expect(isGated('sketchConstruction')).toBe(true);
    expect(isGated('sketchSlot')).toBe(true);
    expect(isGated('sketchChamfer')).toBe(true);
    expect(isGated('sketchPierce')).toBe(true);
  });
});

describe('isGated', () => {
  it.each(EXPECTED_GATED_IDS)('gated 项 %s → true', (toolId) => {
    expect(isGated(toolId)).toBe(true);
  });

  it('显式 full 项（已有建模工具面）→ false', () => {
    expect(isGated('sketch')).toBe(false);
    expect(isGated('extrude')).toBe(false);
    expect(isGated('fillet')).toBe(false);
    expect(isGated('chamfer')).toBe(false);
  });

  it('未登记工具默认 full（完整 UI 面：不灰化不删减）', () => {
    expect(isGated('someFutureTool')).toBe(false);
    expect(isGated('')).toBe(false);
  });
});

// 审计 D3（2026-11-16）：cPlane 保持 full（入口可用、行为不变），但高级定义
// 只读、仅基准面/偏移/世界原点可编辑——作用域注记登记在
// CAPABILITY_SCOPE_NOTES，作为注册表/能力矩阵记录（当前无 UI 消费者；
// 用户可见提示在 CPlaneDialog 的 onlyDatumHint 与逐控件禁用 title），
// 不再只停留在行内注释。
describe('CAPABILITY_SCOPE_NOTES full 能力作用域注记', () => {
  it('cPlane 仍为 full（不改变行为/不禁用编辑），且有可消费的注记键', () => {
    expect(TOOL_CAPABILITIES.cPlane).toBe('full');
    expect(isGated('cPlane')).toBe(false);
    expect(capabilityScopeNoteOf('cPlane')).toEqual({
      availableKey: 'partStudio.capabilities.scope.cPlane.available',
      notImplementedKey: 'partStudio.capabilities.scope.cPlane.notImplemented',
    });
  });

  it('注记键必须引用已注册能力；S3 gated 工具保留历史实现注记', () => {
    for (const [toolId, note] of Object.entries(CAPABILITY_SCOPE_NOTES)) {
      expect(
        ['full', 'gated'],
        `作用域注记引用了未登记能力 ${toolId}`,
      ).toContain(TOOL_CAPABILITIES[toolId]);
      expect(note.availableKey).toBe(`partStudio.capabilities.scope.${toolId}.available`);
      expect(note.notImplementedKey).toBe(`partStudio.capabilities.scope.${toolId}.notImplemented`);
    }
  });

  it('未登记作用域注记默认 undefined', () => {
    expect(capabilityScopeNoteOf('extrude')).toBeUndefined();
    expect(capabilityScopeNoteOf('someFutureTool')).toBeUndefined();
  });

  it('注记 i18n 键在 zh-CN/en 词表存在且非空（键不悬空）', () => {
    for (const locale of ['zh-CN', 'en']) {
      const dict = JSON.parse(readFileSync(
        resolve(__dirname, `../../../common/i18n/locales/${locale}/part-studio.json`),
        'utf8',
      )) as {
        capabilities?: {
          scope?: Record<string, { available?: string; notImplemented?: string }>;
        };
      };
      for (const [toolId, note] of Object.entries(CAPABILITY_SCOPE_NOTES)) {
        const section = dict.capabilities?.scope?.[toolId];
        expect(section?.available, `${locale} 缺少 ${toolId}.available`).toBeTruthy();
        expect(section?.notImplemented, `${locale} 缺少 ${toolId}.notImplemented`).toBeTruthy();
        const availableKey = note.availableKey.split('.').at(-1)!;
        const notImplementedKey = note.notImplementedKey.split('.').at(-1)!;
        expect(section?.[availableKey as 'available']).toBeTruthy();
        expect(section?.[notImplementedKey as 'notImplemented']).toBeTruthy();
      }
    }
  });
});

describe('CAPABILITY_GUIDANCE 引导文案键', () => {
  it('每个 gated 工具都有 titleKey/messageKey 成对引导键', () => {
    for (const toolId of EXPECTED_GATED_IDS) {
      const guidance = CAPABILITY_GUIDANCE[toolId];
      expect(guidance, `缺少 ${toolId} 的引导`).toBeDefined();
      expect(guidance?.titleKey).toBe(`partStudio.capabilities.${toolId}.title`);
      expect(guidance?.messageKey).toBe(`partStudio.capabilities.${toolId}.message`);
    }
  });

  it('引导键以 partStudio.capabilities 前缀命名且非空', () => {
    for (const guidance of Object.values(CAPABILITY_GUIDANCE)) {
      expect(guidance.titleKey.startsWith('partStudio.capabilities.')).toBe(true);
      expect(guidance.messageKey.startsWith('partStudio.capabilities.')).toBe(true);
      expect(guidance.titleKey.endsWith('.title')).toBe(true);
      expect(guidance.messageKey.endsWith('.message')).toBe(true);
    }
  });

  it('不变式：GUIDANCE 键集 === gated 键集（引导与门严格同步）', () => {
    const gatedIds = Object.keys(TOOL_CAPABILITIES)
      .filter((id) => TOOL_CAPABILITIES[id] === 'gated')
      .sort();
    expect(Object.keys(CAPABILITY_GUIDANCE).sort()).toEqual(gatedIds);
  });
});
