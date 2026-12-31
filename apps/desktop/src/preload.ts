import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

import {
  DESKTOP_BRIDGE_KEY,
  PlatformKind,
  type DesktopApi,
  type UpdaterApi,
  type UpdaterState,
} from '@murr/platform/contracts';

import { UPDATER_ARGUMENT, UpdaterChannel } from './ipc';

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

contextBridge.exposeInMainWorld(DESKTOP_BRIDGE_KEY, {
  kind: PlatformKind.Desktop,
  ...(process.argv.includes(UPDATER_ARGUMENT) && { updater }),
} satisfies DesktopApi);
