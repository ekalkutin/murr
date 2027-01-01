import { isAbsolute, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

import { app, net, protocol } from 'electron';

import { API_PREFIX, DEFAULT_SERVER_URL } from '@murr/contracts/server/address';

// Chromium keeps the session cookie in this app's profile.
const forwardToApi = (request: Request, { pathname, search }: URL) =>
  net.fetch(new Request(`${DEFAULT_SERVER_URL}${pathname}${search}`, request), {
    credentials: 'include',
  });

export const serveWeb = () => {
  const root = join(app.getAppPath(), 'web');
  protocol.handle('app', async (request) => {
    const url = new URL(request.url);
    if (url.host !== 'murr') return new Response(null, { status: 404 });
    if (url.pathname.startsWith(`${API_PREFIX}/`))
      return forwardToApi(request, url);

    const file = join(
      root,
      url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname),
    );
    const path = relative(root, file);
    if (path.startsWith('..') || isAbsolute(path))
      return new Response(null, { status: 403 });

    const response = await net.fetch(pathToFileURL(file).href);
    const headers = new Headers(response.headers);
    headers.set(
      'Content-Security-Policy',
      "default-src 'self'; connect-src 'self' https://analytics.kalkutin.dev/api/send; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'",
    );
    return new Response(response.body, { headers, status: response.status });
  });
};
