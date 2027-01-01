import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

import {
  DESKTOP_BRIDGE_KEY,
  PlatformKind,
  type DesktopApi,
  type DockApi,
  type DockWindowApi,
  type UpdaterApi,
  type UpdaterState,
} from '@murr/platform/contracts';

import {
  CAPTURE_SCREEN_CHANNEL,
  DOCK_ARGUMENT,
  DOCK_WINDOW_ARGUMENT,
  DockChannel,
  UPDATER_ARGUMENT,
  UpdaterChannel,
} from './ipc';

const updater: UpdaterApi = {
  getState: () => ipcRenderer.invoke(UpdaterChannel.GetState),
  subscribe: (listener) => {
    const handler = (_event: IpcRendererEvent, state: UpdaterState) =>
      listener(state);
    ipcRenderer.on(UpdaterChannel.StateChanged, handler);
    return () => ipcRenderer.off(UpdaterChannel.StateChanged, handler);
  },
  check: () => ipcRenderer.invoke(UpdaterChannel.Check),
  setAutomaticChecks: (enabled) =>
    ipcRenderer.invoke(UpdaterChannel.SetAutomaticChecks, enabled),
  install: () => ipcRenderer.invoke(UpdaterChannel.Install),
};

const dock: DockApi = {
  place: (placement) => ipcRenderer.send(DockChannel.Place, placement),
};

const dockWindow: DockWindowApi = {
  setPointerInside: (inside) =>
    ipcRenderer.send(DockChannel.SetPointerInside, inside),
  moveTo: (offset) => ipcRenderer.send(DockChannel.MoveTo, offset),
  focus: () => ipcRenderer.send(DockChannel.Focus),
  showMainWindow: () => ipcRenderer.send(DockChannel.ShowMainWindow),
  startScreenAsk: () => ipcRenderer.invoke(DockChannel.StartScreenAsk),
  revealScreenAsk: () => ipcRenderer.send(DockChannel.RevealScreenAsk),
  endScreenAsk: () => ipcRenderer.send(DockChannel.EndScreenAsk),
};

contextBridge.exposeInMainWorld(DESKTOP_BRIDGE_KEY, {
  kind: PlatformKind.Desktop,
  captureScreen: () => ipcRenderer.invoke(CAPTURE_SCREEN_CHANNEL),
  ...(process.argv.includes(UPDATER_ARGUMENT) && { updater }),
  ...(process.argv.includes(DOCK_ARGUMENT) && { dock }),
  ...(process.argv.includes(DOCK_WINDOW_ARGUMENT) && { dockWindow }),
} satisfies DesktopApi);
