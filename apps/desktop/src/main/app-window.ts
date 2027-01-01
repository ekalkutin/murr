import { join } from 'node:path';

import {
  app,
  BrowserWindow,
  type BrowserWindowConstructorOptions,
} from 'electron';

type Options = Omit<BrowserWindowConstructorOptions, 'webPreferences'> & {
  preloadArguments: string[];
};

export const createAppWindow = ({ preloadArguments, ...options }: Options) => {
  const window = new BrowserWindow({
    show: false,
    ...options,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: preloadArguments,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window;
};

export const loadApp = (window: BrowserWindow) =>
  window.loadURL(app.isPackaged ? 'app://murr/' : 'http://localhost:5173/');
