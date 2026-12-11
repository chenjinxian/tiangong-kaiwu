/**
 * Copyright (c) LubanCAD. All rights reserved.
 *
 * Onshape 式选择工具的默认工具生命周期（2026-11-03）：
 * - 注册为 ToolAdmin 默认工具（工具退出/视图工具结束自动回到它）；
 * - dialog/草图打开时 pause({clearSelection:true})，关闭后 resume；
 * - 卸载/连接失效恢复 core Select 并清空选择；
 * - 注册 BRep 命令协调器的 hover 控制器（Task 6 接线）。
 */
import { useCallback, useEffect, useRef } from 'react';
import {
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
  PrimitiveTool,
} from '@itwin/core-frontend';
import type { BriefcaseConnection, ScreenViewport } from '@itwin/core-frontend';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import { OnshapeSelectTool } from '../tools/modeling/OnshapeSelectTool.js';
import type { OnshapeSelectOptions } from '../tools/modeling/OnshapeSelectTool.js';
import { activeOnshapeSelect } from '../internal/onshape-selection-runtime.js';
import { registerBrepHoverController } from '../internal/brep-command-coordinator.js';
import {
  applyCanvasSelection,
  clearCanvasSelection,
  syncCanvasSelectionProjection,
} from '../internal/selection-authority.js';
import { isSketchV2Selection } from '../internal/sketch-v2-selection.js';

function toast(message: string): void {
  IModelApp.notifications.outputMessage(
    new NotifyMessageDetails(OutputMessagePriority.Error, message),
  );
}

export function useOnshapeSelection(
  connection: BriefcaseConnection | undefined,
  viewport: ScreenViewport | null | undefined,
  paused: boolean,
  /** R2-WEB：trusted bodyKey 集（undefined=读面不可用，保持 legacy 放行）。 */
  trustedBodyKeys?: ReadonlySet<string>,
): void {
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  // R2-WEB：trusted bodyKey 集只经 ref 取用——body 刷新不重建选择工具。
  const trustedBodyKeysRef = useRef(trustedBodyKeys);
  trustedBodyKeysRef.current = trustedBodyKeys;

  /**
   * 每次 connection/viewport effect 运行/清理时递增。异步启动在 resolve 时若代数
   * 已变化（卸载/连接切换/连接失效），说明该启动已过期——退出装上的选择工具，
   * 防止其继续用旧连接写选择。
   */
  const effectGeneration = useRef(0);

  /**
   * 默认工具启动失败时回退 core Select，避免“看似有工具、实际无工具”。
   * 启动是异步的（activeTool 在 run 完成前仍为空），同一挂载内 connection/viewport
   * effect 与 paused effect 都可能请求启动——用 in-flight 守卫保证只发一次请求。
   */
  const startRequested = useRef(false);
  const requestStart = useCallback((admin: typeof IModelApp.toolAdmin): Promise<void> => {
    if (startRequested.current)
      return Promise.resolve();

    const generation = effectGeneration.current;
    startRequested.current = true;
    return admin.startDefaultTool()
      .catch((err: unknown) => {
        // 回退 core Select：换默认工具 + 清旧参数，并真正启动它（否则用户无工具可用）。
        admin.defaultToolId = 'Select';
        admin.defaultToolArgs = undefined;
        toast(err instanceof Error ? err.message : String(err));
        return admin.startDefaultTool().catch(() => undefined);
      })
      .finally(() => {
        startRequested.current = false;
        if (generation !== effectGeneration.current) {
          const tool = admin.activeTool;
          if (tool instanceof OnshapeSelectTool)
            void tool.exitTool();
        }
      });
  }, []);

  useEffect(() => {
    const generation = ++effectGeneration.current;
    const admin = IModelApp.toolAdmin;
    // 首次挂载时 viewer 尚未 startup（useViewport 的 acquireViewer 异步链），
    // toolAdmin 可能未就绪；connection/viewport 落定后本 effect 会重跑。
    if (!admin)
      return;

    // 连接/视口失效（切换中/关闭文档）：恢复 core Select 默认并清参数，
    // 防止旧连接的 Onshape 工具配置残留。
    if (!connection || !viewport) {
      if (admin.defaultToolId === OnshapeSelectTool.toolId) {
        admin.defaultToolId = 'Select';
        admin.defaultToolArgs = undefined;
      }
      return;
    }

    let disposed = false;
    IModelApp.tools.register(OnshapeSelectTool);

    const options: OnshapeSelectOptions = {
      connectionKey: connection.key,
      // R2-WEB：视口选择与树/对话框/Ribbon 共用同一 trustedBodies 边界；
      // 读面不可用（undefined）时保持 legacy 放行。
      isBodyTrusted: (bodyKey) => {
        const trusted = trustedBodyKeysRef.current;
        return trusted === undefined || trusted.has(bodyKey);
      },
      // undo/redo 后 BriefcaseConnection 自动 restartPrimitiveTool：新实例按此
      // 快照恢复 face/edge/vertex 高亮（store 是选择权威，onCleanup 不清它）。
      getSelectionSnapshot: () => usePartStudioStore.getState().canvas.selection,
      onSelectionChanged: (selection) => {
        // 已清理/过期（卸载或连接切换）的旧工具不得再把选择写回 store。
        if (disposed || generation !== effectGeneration.current)
          return;
        // X-03 单一权威：子实体工具的任一次选择（面/边/点，或空白清除）都
        // 终止整零件选择——清树 + 写 store，并把 selectionSet 投影为空
        // （子实体不进入元素级 SelectionSet）。
        applyCanvasSelection(connection, selection, { clearTree: true });
      },
      onError: toast,
    };

    admin.defaultToolId = OnshapeSelectTool.toolId;
    admin.defaultToolArgs = [options];

    if (!pausedRef.current)
      void requestStart(admin);

    const removeToolListener = admin.activeToolChanged.addListener((tool) => {
      if (pausedRef.current) {
        // dialog/草图期间工具激活：清 body/树/selectionSet，防止新装工具重新
        // 写入旧 body 选择；但**保留草图选择**（v1 sketchEntity + v2
        // sketchV2Entity/Vertex/Constraint）——草图会话内的实体/约束预选是
        // 草图工具的合法输入（live 2026-11-19：框选相连段 → 偏移 ▾ → 槽，
        // 工具以预选链生成槽；v2 管理 UI 的 Delete/编辑路由同样依赖预选在
        // 工具切换后仍存活）。进入草图时 paused effect 已清过旧 body 选择。
        const keepSketch = usePartStudioStore.getState().canvas.selection
          .filter((entry) => entry.kind === 'sketchEntity' || isSketchV2Selection(entry));
        if (keepSketch.length > 0)
          applyCanvasSelection(connection, keepSketch, { clearTree: true });
        else
          clearCanvasSelection(connection);
        if (tool instanceof OnshapeSelectTool)
          void tool.pause(true);
        return;
      }

      // 空闲态切到其它工具 = 「启动其它工具清空选择」（spec §4）。undo/redo
      // 的 restartPrimitiveTool 会装回 OnshapeSelectTool，不属于此分支，
      // store 选择由新实例按快照恢复高亮。
      // 只对 **PrimitiveTool 替换**清空；ViewTool/InputCollector（中键平移、
      // 旋转、缩放）会临时占据 activeTool 并挂起本工具，不得清除选择/树。
      if (tool instanceof PrimitiveTool && !(tool instanceof OnshapeSelectTool)) {
        // X-03：清 store/树，但**保留 selectionSet**——activeToolChanged 先于
        // ElementSetTool.onPostInstall，DeleteElements/Move 等要把 SelectionSet
        // 拷进 agenda（C6 全局 Delete 守卫依赖该输入）。工具退出、Onshape 工具
        // 重新激活时由下方 sync 收口，恢复“store 为唯一权威”的投影。
        clearCanvasSelection(connection, { preserveToolSelection: true });
      } else if (tool instanceof OnshapeSelectTool) {
        // 工具退出/undo-redo restart 装回默认选择工具：按 store 重新投影，
        // 清掉工具启动期间保留的旧 SelectionSet。
        syncCanvasSelectionProjection(connection);
      }
    });

    const removeHoverController = registerBrepHoverController({
      suspend: async () => { await activeOnshapeSelect()?.suspendForCommand(); },
      resume: () => { activeOnshapeSelect()?.resumeAfterCommand(); },
    });

    return () => {
      disposed = true;
      effectGeneration.current += 1;
      removeToolListener();
      removeHoverController();
    };
  }, [connection, viewport, requestStart]);

  useEffect(() => {
    const admin = IModelApp.toolAdmin;
    if (!admin || admin.defaultToolId !== OnshapeSelectTool.toolId)
      return;

    const tool = admin.activeTool;
    if (paused) {
      if (tool instanceof OnshapeSelectTool)
        void tool.pause(true);
      // 用户确认“打开对话框/草图即清空选择”：store + 树 + selectionSet 一并清
      //（X-03 唯一投影写点），防止 store 空但 SelectionSet 残留旧 body。
      clearCanvasSelection(connection);
      return;
    }

    if (tool instanceof OnshapeSelectTool)
      tool.resume();
    else
      void requestStart(admin);
  }, [paused, connection, viewport, requestStart]);

  useEffect(() => () => {
    effectGeneration.current += 1;
    const admin = IModelApp.toolAdmin;
    if (admin?.defaultToolId === OnshapeSelectTool.toolId) {
      admin.defaultToolId = 'Select';
      admin.defaultToolArgs = undefined;
      if (admin.activeTool instanceof OnshapeSelectTool)
        void admin.startDefaultTool();
    }
    // 卸载时连接可能已释放：只清 store/树，不触 selectionSet。
    clearCanvasSelection(undefined);
  }, []);
}
