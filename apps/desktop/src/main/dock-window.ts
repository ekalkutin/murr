import { setTimeout as wait } from 'node:timers/promises';

import {
  BrowserWindow,
  ipcMain,
  screen,
  type Display,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron';

import { DockEdge, type DockPlacement } from '@murr/platform/contracts';

import { DOCK_WINDOW_ARGUMENT, DockChannel } from '../ipc';

import { createAppWindow, loadApp } from './app-window';
import { captureScreen } from './screen-capture';

const WIDTH = 502;
const HEIGHT = 640;
/** The compositor needs a few frames to apply opacity and bounds. */
const REPAINT_MS = 100;

/**
 * Linux does not forward the pointer through a window, and WSL has no
 * transparent windows. The dock stays in the main window there.
 */
export const dockWindowSupported =
  process.platform === 'win32' || process.platform === 'darwin';

type Dock = {
  window: BrowserWindow;
  main: BrowserWindow;
  placement: DockPlacement;
  asking: boolean;
};

const isOffset = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 1;

const isPlacement = (value: unknown): value is DockPlacement => {
  if (typeof value !== 'object' || value === null) return false;
  const { visible, edge, offset } = value as Partial<DockPlacement>;
  return (
    typeof visible === 'boolean' &&
    (edge === DockEdge.Left || edge === DockEdge.Right) &&
    isOffset(offset)
  );
};

const dockBounds = ({ workArea }: Display, placement: DockPlacement) => {
  const height = Math.min(HEIGHT, workArea.height);
  const { edge, offset } = placement;
  return {
    x:
      edge === DockEdge.Left ? workArea.x : workArea.x + workArea.width - WIDTH,
    y: workArea.y + Math.round((workArea.height - height) * offset),
    width: WIDTH,
    height,
  };
};

export const startDock = () => {
  let dock: Dock | null = null;

  const display = ({ main }: Dock) =>
    screen.getDisplayMatching(main.getNormalBounds());

  const settle = () => {
    if (!dock || dock.asking) return;
    dock.window.setBounds(dockBounds(display(dock), dock.placement));
  };

  const open = (main: BrowserWindow, placement: DockPlacement): Dock => {
    const window = createAppWindow({
      ...dockBounds(
        screen.getDisplayMatching(main.getNormalBounds()),
        placement,
      ),
      type: process.platform === 'darwin' ? 'panel' : undefined,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      enableLargerThanScreen: true,
      preloadArguments: [DOCK_WINDOW_ARGUMENT],
    });
    window.setAlwaysOnTop(true, 'screen-saver');
    window.setIgnoreMouseEvents(true, { forward: true });
    if (process.platform === 'darwin')
      window.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true,
        skipTransformProcessType: true,
      });

    window.once('ready-to-show', () => {
      if (dock?.placement.visible) window.showInactive();
    });
    window.once('closed', () => {
      dock = null;
    });
    // Otherwise the dock would keep the app running without a main window.
    main.once('closed', () => {
      if (!window.isDestroyed()) window.destroy();
    });
    main.on('moved', settle);
    void loadApp(window);
    return { window, main, placement, asking: false };
  };

  const fromDock = ({ sender }: IpcMainEvent | IpcMainInvokeEvent) =>
    dock?.window.webContents === sender ? dock : null;

  ipcMain.on(DockChannel.Place, ({ sender }, placement: unknown) => {
    const main = BrowserWindow.fromWebContents(sender);
    if (!main || !isPlacement(placement)) return;
    if (!dock) {
      if (placement.visible) dock = open(main, placement);
      return;
    }
    const shown = dock.placement.visible;
    dock.placement = placement;
    settle();
    if (placement.visible && !shown) dock.window.showInactive();
    if (!placement.visible) dock.window.hide();
  });

  ipcMain.on(DockChannel.SetPointerInside, (event, inside: unknown) => {
    const current = fromDock(event);
    if (!current || current.asking) return;
    current.window.setIgnoreMouseEvents(inside !== true, { forward: true });
  });

  ipcMain.on(DockChannel.MoveTo, (event, offset: unknown) => {
    const current = fromDock(event);
    if (!current || !isOffset(offset)) return;
    current.placement = { ...current.placement, offset };
    settle();
  });

  ipcMain.on(DockChannel.Focus, (event) => fromDock(event)?.window.focus());

  ipcMain.on(DockChannel.ShowMainWindow, (event) => {
    const main = fromDock(event)?.main;
    if (!main) return;
    if (main.isMinimized()) main.restore();
    main.show();
    main.focus();
  });

  ipcMain.handle(DockChannel.StartScreenAsk, async (event) => {
    const current = fromDock(event);
    if (!current || current.asking) throw new Error('The dock is not ready');
    const { window, main } = current;
    const target = screen.getDisplayMatching(window.getBounds());
    current.asking = true;
    window.setOpacity(0);
    try {
      await wait(REPAINT_MS);
      const screenshot = await captureScreen(target, main);
      window.setIgnoreMouseEvents(false);
      window.setBounds(target.bounds);
      return screenshot;
    } catch (error) {
      current.asking = false;
      window.setOpacity(1);
      throw error;
    }
  });

  ipcMain.on(DockChannel.RevealScreenAsk, (event) => {
    const current = fromDock(event);
    if (!current?.asking) return;
    current.window.setOpacity(1);
    current.window.focus();
  });

  ipcMain.on(DockChannel.EndScreenAsk, async (event) => {
    const current = fromDock(event);
    if (!current?.asking) return;
    const { window } = current;
    window.setOpacity(0);
    current.asking = false;
    settle();
    await wait(REPAINT_MS);
    if (window.isDestroyed()) return;
    window.setOpacity(1);
    window.focus();
  });

  screen.on('display-metrics-changed', settle);
  screen.on('display-removed', settle);
};
