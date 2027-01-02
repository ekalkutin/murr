import { createServer, type Server } from 'node:http';

import { Logger } from '@nestjs/common';

import { MCP_LOOPBACK_RETURN_URL } from '@murr/contracts/daemon/chats';

import { ReturnListener } from '../application/ports/index.js';

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const pageOf = (text: string): string =>
  `<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width"><title>Murr</title><p>${text}</p></html>`;

export class ReturnListenerImpl extends ReturnListener {
  private readonly logger = new Logger('MCP');
  private server: Server | null = null;

  constructor(private readonly url = new URL(MCP_LOOPBACK_RETURN_URL)) {
    super();
  }

  public override open(finish: (query: string) => Promise<boolean>): void {
    if (this.server) return;

    const server = createServer((request, response) => {
      const { pathname, search } = new URL(request.url ?? '', this.url);
      if (request.method !== 'GET' || pathname !== this.url.pathname)
        return void response.writeHead(404).end();
      void finish(search).then((isSignedIn) =>
        response
          .writeHead(200, HEADERS)
          .end(
            pageOf(
              isSignedIn
                ? 'Вход выполнен. Вернитесь в Murr.'
                : 'Войти не получилось. Вернитесь в Murr и попробуйте ещё раз.',
            ),
          ),
      );
    });
    // Адрес возврата всё равно можно вставить в Murr.
    server.on('error', (error) => {
      this.logger.warn(`Cannot wait for the browser: ${error.message}`);
      if (this.server === server) this.server = null;
    });
    server.listen(Number(this.url.port), this.url.hostname).unref();
    this.server = server;
  }

  public override close(): void {
    this.server?.close();
    this.server = null;
  }
}
