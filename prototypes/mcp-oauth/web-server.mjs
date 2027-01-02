// Сервер murr: отдаёт страницу и пишет журнал, как nginx с настройками по умолчанию.
import { readFile } from 'node:fs/promises';

import { listen } from './lib.mjs';

export const startWebServer = async () => {
  const log = [];
  const { server, port } = await listen(async (request, response) => {
    log.push(
      `${request.method} ${request.url} referer=${request.headers.referer ?? '-'}`,
    );
    response
      .writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'referrer-policy': 'no-referrer',
      })
      .end(await readFile(new URL('page.html', import.meta.url)));
  });
  return {
    origin: `http://localhost:${port}`,
    log,
    close: () => server.close(),
  };
};
