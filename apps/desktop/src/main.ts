import { join } from 'node:path';

import { app, BrowserWindow, protocol, shell } from 'electron';

import { UPDATER_ARGUMENT } from './ipc';
import { serveWeb } from './main/protocol';
import { startUpdater, updaterSupported } from './main/updater';

const WEB_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

const createWindow = () => {
  const window = new BrowserWindow({
    show: false,
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    icon: app.isPackaged
      ? join(app.getAppPath(), 'web/app-512.png')
      : undefined,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: updaterSupported ? [UPDATER_ARGUMENT] : [],
    },
  });

  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    // Addresses in replies of agents may start any program of the system.
    if (WEB_PROTOCOLS.has(new URL(url).protocol)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window.loadURL(
    app.isPackaged ? 'app://murr/' : 'http://localhost:5173/',
  );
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
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) void createWindow();
  });
  return createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
