import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';

import type { createMachine } from './machine.ts';
import {
  SECRET_HEADER,
  type AttemptResult,
  type Mode,
  type PageReport,
  type Status,
} from './shared.ts';

const BODY_LIMIT_BYTES = 64 * 1024;
const MODES: Mode[] = ['computer', 'wifi', 'mobile'];

type Options = {
  secret: string;
  stunServers: string[];
  machine: ReturnType<typeof createMachine>;
  results: () => AttemptResult[];
  status: Omit<Status, 'isWaitingForCode' | 'results'>;
};

type ApiBody = {
  mode: Mode;
  isHinted?: boolean;
  id: string;
  sdp: string;
  code: string;
  report: PageReport;
};

const readBody = async (request: IncomingMessage): Promise<ApiBody> => {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > BODY_LIMIT_BYTES)
      throw new Error('Слишком длинный запрос');
  }
  return JSON.parse(body || '{}');
};

const loadPage = async (stunServers: string[]) => {
  const read = (name: string) =>
    readFile(join(import.meta.dirname, name), 'utf8');
  const [html, page, shared, summary] = await Promise.all(
    ['page.html', 'page.ts', 'shared.ts', 'summary.ts'].map(read),
  );
  const script = (source: string) => ({
    type: 'text/javascript',
    body: stripTypeScriptTypes(source),
  });
  return new Map([
    [
      '/',
      {
        type: 'text/html; charset=utf-8',
        body: html!.replace('{{stun}}', stunServers.join(' ')),
      },
    ],
    ['/page.ts', script(page!)],
    ['/shared.ts', script(shared!)],
    ['/summary.ts', script(summary!)],
  ]);
};

export const createProbeServer = async (options: Options) => {
  const { machine, results, status } = options;
  const files = await loadPage(options.stunServers);
  const secret = Buffer.from(options.secret);

  const isAllowed = (request: IncomingMessage) => {
    const given = Buffer.from(String(request.headers[SECRET_HEADER] ?? ''));
    return given.length === secret.length && timingSafeEqual(given, secret);
  };

  const handlers: Record<
    string,
    (body: ApiBody, request: IncomingMessage) => unknown
  > = {
    '/api/status': (): Status => ({
      ...status,
      isWaitingForCode: machine.isWaitingForCode(),
      results: results(),
    }),
    '/api/attempt': ({ mode, isHinted = false }, request) => {
      if (!MODES.includes(mode)) throw new Error('Неизвестная проверка');
      const address = request.socket.remoteAddress!.replace('::ffff:', '');
      return machine.create(mode, isHinted, address);
    },
    '/api/answer': ({ id, sdp }) => machine.answer(id, sdp),
    '/api/code': ({ code }) => ({ isAccepted: machine.enterCode(code) }),
    '/api/report': ({ id, report }) => machine.report(id, report),
  };

  return createServer(async (request, response) => {
    const send = (code: number, body: string, type = 'application/json') => {
      response.writeHead(code, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(body);
    };
    const path = request.url?.split('?')[0] ?? '/';
    const file = files.get(path);
    if (request.method === 'GET' && file) {
      send(200, file.body, file.type);
      return;
    }
    const handler = Object.hasOwn(handlers, path) && handlers[path];
    if (request.method !== 'POST' || !handler) {
      send(404, '{}');
      return;
    }
    if (!isAllowed(request)) {
      send(403, '{}');
      return;
    }
    try {
      const result = await handler(await readBody(request), request);
      send(200, JSON.stringify(result ?? {}));
    } catch (error) {
      send(400, JSON.stringify({ error: (error as Error).message }));
    }
  });
};
