import { join } from 'node:path';

import { app, BrowserWindow, protocol } from 'electron';

import { DOCK_ARGUMENT, UPDATER_ARGUMENT } from './ipc';
import { createAppWindow, loadApp } from './main/app-window';
import { dockWindowSupported, startDock } from './main/dock-window';
import { serveWeb } from './main/protocol';
import { startScreenCapture } from './main/screen-capture';
import { startUpdater, updaterSupported } from './main/updater';

const createWindow = () => {
  const window = createAppWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    icon: app.isPackaged
      ? join(app.getAppPath(), 'web/app-512.png')
      : undefined,
    preloadArguments: [
      ...(updaterSupported ? [UPDATER_ARGUMENT] : []),
      ...(dockWindowSupported ? [DOCK_ARGUMENT] : []),
    ],
  });

  window.once('ready-to-show', () => window.show());
  return loadApp(window);
};

if (process.platform === 'win32') {
  // Match appId in electron-builder.yml so Windows groups the app with its
  // pinned shortcut. Keep development windows in a separate taskbar group.
  app.setAppUserModelId(
    app.isPackaged ? 'app.murr.desktop' : 'app.murr.desktop.dev',
  );
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);

app.whenReady().then(() => {
  if (app.isPackaged) serveWeb();
  if (updaterSupported) startUpdater();
  if (dockWindowSupported) startDock();
  startScreenCapture();
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) void createWindow();
  });
  return createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
