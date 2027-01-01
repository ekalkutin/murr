import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { app, BrowserWindow, protocol } from 'electron';

const daemonId = process.env.DAEMON_ID ?? 'agents';
const signalingUrl = process.env.SIGNALING_URL ?? 'ws://agents.local:8787';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true } },
]);

const serve = () =>
  // Same origin and policy as in apps/desktop, plus the signaling address.
  protocol.handle('app', async (request) => {
    const { pathname } = new URL(request.url);
    const file = pathname === '/' ? 'index.html' : 'client.ts';
    return new Response(await readFile(join(import.meta.dirname, file)), {
      headers: {
        'Content-Type': file.endsWith('.ts') ? 'text/javascript' : 'text/html',
        'Content-Security-Policy': `default-src 'self'; connect-src 'self' ${signalingUrl}`,
      },
    });
  });

const openWindow = () => {
  const window = new BrowserWindow({
    width: 900,
    height: 700,
    autoHideMenuBar: true,
    webPreferences: { sandbox: true },
  });
  const query = new URLSearchParams({
    signaling: signalingUrl,
    daemon: daemonId,
  });
  return window.loadURL(`app://murr/?${query}`);
};

app.on('window-all-closed', () => app.quit());
// Electron becomes ready only after this module loads, so it cannot be awaited here.
void app.whenReady().then(() => {
  serve();
  return openWindow();
});
