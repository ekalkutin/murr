import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, BrowserWindow, ipcMain } from 'electron';
import electronUpdater from 'electron-updater';

import { UpdateStatusKind, type UpdaterState } from '@murr/platform/contracts';

import { UpdaterChannel } from '../ipc';

const STARTUP_DELAY = 5_000;
const CHECK_INTERVAL = 60 * 60 * 1_000;
const WINDOWS_ARM64_CHANNEL = 'latest-arm64';

// Another check would discard a downloaded update before replacing it.
const BUSY_KINDS = new Set<UpdaterState['status']['kind']>([
  UpdateStatusKind.Checking,
  UpdateStatusKind.Downloading,
  UpdateStatusKind.Ready,
]);

// Updating a deb needs root and macOS builds are not released yet.
export const updaterSupported =
  app.isPackaged &&
  (process.platform === 'win32' ||
    (process.platform === 'linux' && Boolean(process.env.APPIMAGE)));

const settingsPath = () => join(app.getPath('userData'), 'updater.json');

const readAutomaticChecks = () => {
  try {
    const settings = JSON.parse(readFileSync(settingsPath(), 'utf8'));
    return settings.automaticChecks !== false;
  } catch {
    // The file is missing until the setting is changed.
    return true;
  }
};

export const startUpdater = () => {
  const { autoUpdater } = electronUpdater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  if (process.platform === 'win32' && process.arch === 'arm64') {
    // Windows manifests have no architecture suffix, so CI publishes ARM64 in
    // its own channel.
    autoUpdater.channel = WINDOWS_ARM64_CHANNEL;
  }
  // Assigning a channel turns downgrades on.
  autoUpdater.allowDowngrade = false;

  let state: UpdaterState = {
    currentVersion: app.getVersion(),
    automaticChecks: readAutomaticChecks(),
    status: { kind: UpdateStatusKind.Idle },
  };
  const setState = (patch: Partial<UpdaterState>) => {
    state = { ...state, ...patch };
    for (const window of BrowserWindow.getAllWindows())
      window.webContents.send(UpdaterChannel.StateChanged, state);
  };

  autoUpdater.on('checking-for-update', () =>
    setState({ status: { kind: UpdateStatusKind.Checking } }),
  );
  autoUpdater.on('update-not-available', () =>
    setState({ status: { kind: UpdateStatusKind.UpToDate } }),
  );
  autoUpdater.on('update-available', ({ version }) =>
    setState({
      status: { kind: UpdateStatusKind.Downloading, version, percent: 0 },
    }),
  );
  autoUpdater.on('download-progress', (progress) => {
    const { status } = state;
    const percent = Math.floor(progress.percent);
    if (
      status.kind === UpdateStatusKind.Downloading &&
      status.percent !== percent
    )
      setState({ status: { ...status, percent } });
  });
  autoUpdater.on('update-downloaded', ({ version }) =>
    setState({ status: { kind: UpdateStatusKind.Ready, version } }),
  );
  autoUpdater.on('error', () =>
    setState({ status: { kind: UpdateStatusKind.Error } }),
  );

  const check = async () => {
    if (BUSY_KINDS.has(state.status.kind)) return;
    try {
      const result = await autoUpdater.checkForUpdates();
      // The caller waits for the check only, the download reports its progress.
      result?.downloadPromise?.catch(() => {});
    } catch {
      // electron-updater logs failures and emits the error event.
    }
  };

  let timer: NodeJS.Timeout | undefined;
  const schedule = (delay: number) => {
    clearTimeout(timer);
    if (!state.automaticChecks) return;
    timer = setTimeout(() => {
      schedule(CHECK_INTERVAL);
      void check();
    }, delay);
  };

  ipcMain.handle(UpdaterChannel.GetState, () => state);
  ipcMain.handle(UpdaterChannel.Check, check);
  ipcMain.handle(
    UpdaterChannel.SetAutomaticChecks,
    (_event, enabled: unknown) => {
      if (typeof enabled !== 'boolean')
        throw new TypeError('enabled must be a boolean');
      writeFileSync(
        settingsPath(),
        JSON.stringify({ automaticChecks: enabled }),
      );
      setState({ automaticChecks: enabled });
      schedule(0);
    },
  );
  ipcMain.handle(UpdaterChannel.Install, () => {
    if (state.status.kind === UpdateStatusKind.Ready)
      autoUpdater.quitAndInstall(false, true);
  });

  schedule(STARTUP_DELAY);
};
