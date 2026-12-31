import { isAbsolute, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

import { app, net, protocol } from 'electron';

export const serveWeb = () => {
  const root = join(app.getAppPath(), 'web');
  protocol.handle('app', async (request) => {
    const url = new URL(request.url);
    if (url.host !== 'murr') return new Response(null, { status: 404 });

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
