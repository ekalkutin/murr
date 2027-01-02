import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { pipeline } from 'node:stream/promises';

import { Injectable, Logger } from '@nestjs/common';

import { McpServers } from '../application/mcp-servers.js';
import type { McpUrlServer } from '../domain/mcp-server.js';

import {
  McpUpstream,
  UpstreamException,
  UpstreamProblem,
} from './mcp-upstream.js';

const HOST = '127.0.0.1';
const BODY_MAX_BYTES = 64 * 1024 * 1024;
const FORWARDED_HEADERS = [
  'accept',
  'content-type',
  'last-event-id',
  'mcp-method',
  'mcp-name',
  'mcp-protocol-version',
  'mcp-session-id',
];
/** Без `WWW-Authenticate` и `Location`: CLI начал бы свой вход или ушёл мимо прокси. */
const RETURNED_HEADERS = [
  'cache-control',
  'content-encoding',
  'content-type',
  'mcp-session-id',
  'retry-after',
];
const SERVER_ERROR = -32000;

/** Ответ для агента: он расскажет пользователю, что делать. */
const EXPLANATIONS: Record<UpstreamProblem, string> = {
  [UpstreamProblem.SignInNeeded]:
    'the sign-in has ended. Ask the user to sign in to it again in the settings of Murr, in the list of MCP servers.',
  [UpstreamProblem.SignInUnavailable]:
    'its sign-in service does not answer, so Murr could not renew the sign-in. Try again later.',
  [UpstreamProblem.KeyRefused]:
    'it does not accept the key. Ask the user to check the key of this MCP server in the settings of Murr.',
  [UpstreamProblem.Unreachable]:
    'it did not answer. The call may have been carried out, so check before you repeat it.',
  [UpstreamProblem.Moved]:
    'it has moved to another address. Ask the user to change the address of this MCP server in the settings of Murr.',
};
const TAKEN_AWAY =
  'the user has taken this MCP server away from you. Do not look for a way around it.';

type Session = Readonly<{
  agentId: string;
  requests: Map<AbortController, string>;
}>;

export type ProxyAccess = Readonly<{
  /** Адрес сервера на этой машине. */
  urlOf: (serverId: string) => string;
  key: string;
  close: () => void;
}>;

/**
 * Через него агенты ходят к серверам по адресу. Ключей и токенов агент не видит,
 * а забрать сервер или войти заново можно посреди его работы.
 */
@Injectable()
export class McpProxy {
  private readonly logger = new Logger('MCP');
  private readonly sessions = new Map<string, Session>();
  private listening: Promise<Server> | null = null;

  constructor(
    private readonly servers: McpServers,
    private readonly upstream: McpUpstream,
  ) {
    servers.changes.subscribe(() => this.stopForbidden());
  }

  /** У каждой сессии агента свой ключ. Живёт он, пока сессия открыта. */
  public async open(agentId: string): Promise<ProxyAccess> {
    const { port } = (await this.listen()).address() as AddressInfo;
    const key = randomBytes(32).toString('base64url');
    const session: Session = { agentId, requests: new Map() };
    this.sessions.set(key, session);
    return {
      key,
      urlOf: (serverId) => `http://${HOST}:${port}/${serverId}`,
      close: () => {
        this.sessions.delete(key);
        for (const request of session.requests.keys()) request.abort();
      },
    };
  }

  public async close(): Promise<void> {
    const server = await this.listening;
    this.listening = null;
    server?.closeAllConnections();
    server?.close();
  }

  private listen(): Promise<Server> {
    this.listening ??= this.start().catch((error: unknown) => {
      this.listening = null;
      throw error;
    });
    return this.listening;
  }

  private async start(): Promise<Server> {
    const server = createServer((request, response) => {
      this.handle(request, response).catch((error: unknown) => {
        this.logger.error(`Could not pass on a request: ${nameOf(error)}`);
        if (response.headersSent) response.destroy();
        else response.writeHead(500).end();
      });
    });
    // Инструмент может работать долго, а поток событий не заканчивается вовсе.
    server.requestTimeout = 0;
    server.listen(0, HOST);
    await once(server, 'listening');
    server.unref();
    return server;
  }

  private async handle(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    const session = isFromPage(request) ? null : this.sessionOf(request);
    if (!session) return void response.writeHead(403).end();

    const body = await readBody(request);
    if (!body) return void response.writeHead(413).end();

    const serverId = request.url?.slice(1) ?? '';
    const server = this.serverFor(session, serverId);
    if (!server) return explain(request, response, body, TAKEN_AWAY);

    const abort = new AbortController();
    session.requests.set(abort, serverId);
    response.on('close', () => {
      session.requests.delete(abort);
      abort.abort();
    });
    try {
      const answer = await this.upstream.request(server, {
        method: request.method ?? 'POST',
        headers: pick(request, FORWARDED_HEADERS),
        body: body.length ? body : undefined,
        signal: abort.signal,
      });
      response.writeHead(
        answer.statusCode ?? 502,
        pick(answer, RETURNED_HEADERS),
      );
      // Событий может не быть долго, а агент ждёт хотя бы заголовков.
      response.flushHeaders();
      // Оборвать ответ могут обе стороны, и это не сбой.
      await pipeline(answer, response).catch(() => {});
    } catch (error) {
      if (!(error instanceof UpstreamException)) throw error;
      if (response.destroyed) return;
      const isForbidden = !this.serverFor(session, serverId);
      if (!isForbidden) this.report(server, error);
      explain(
        request,
        response,
        body,
        isForbidden
          ? TAKEN_AWAY
          : `${server.name} is not available now: ${EXPLANATIONS[error.problem]}`,
      );
    }
  }

  private sessionOf({ headers }: IncomingMessage): Session | null {
    const key = /^Bearer (.+)$/i.exec(headers.authorization ?? '')?.[1];
    return (key && this.sessions.get(key)) || null;
  }

  /** Сервер и агента сверяет при каждом запросе: выбор действует сразу. */
  private serverFor(
    { agentId }: Session,
    serverId: string,
  ): McpUrlServer | null {
    const server = this.servers.findUrl(serverId);
    return server?.agentIds.includes(agentId) ? server : null;
  }

  private stopForbidden(): void {
    for (const session of this.sessions.values())
      for (const [request, serverId] of session.requests)
        if (!this.serverFor(session, serverId)) request.abort();
  }

  private report({ name }: McpUrlServer, error: UpstreamException): void {
    const cause = error.cause ? `, ${nameOf(error.cause)}` : '';
    this.logger.warn(`The MCP server ${name}: ${error.problem}${cause}`);
  }
}

/**
 * Страница в браузере могла бы достучаться до порта на этой машине. Браузер
 * выдают эти заголовки, а чужое имя, за которым прячется наш адрес, — `Host`.
 */
const isFromPage = ({ headers, socket }: IncomingMessage): boolean =>
  headers.host !== `${HOST}:${socket.localPort}` ||
  headers.origin !== undefined ||
  headers['sec-fetch-site'] !== undefined;

const readBody = async (request: IncomingMessage): Promise<Buffer | null> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > BODY_MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

const pick = (
  { headers }: IncomingMessage,
  names: readonly string[],
): Record<string, string> =>
  Object.fromEntries(
    names.flatMap((name) => {
      const value = headers[name];
      return value === undefined ? [] : [[name, String(value)]];
    }),
  );

/** Код и имя, но не текст: в нём бывает адрес с ключом. */
const nameOf = (error: unknown): string => {
  if (!(error instanceof Error)) return 'unknown';
  return 'code' in error ? String(error.code) : error.name;
};

type Message = Readonly<{ id?: string | number; method?: string }>;

/**
 * Не код HTTP: при `401` CLI начинает собственный вход, а другие показывает
 * агенту без объяснений.
 */
const explain = (
  { method }: IncomingMessage,
  response: ServerResponse,
  body: Buffer,
  text: string,
): void => {
  // Поток событий сервер давать не обязан.
  if (method !== 'POST') return void response.writeHead(405).end();

  const message = parse(body);
  if (message?.id === undefined) return void response.writeHead(202).end();

  const reply = {
    jsonrpc: '2.0',
    id: message.id,
    ...(message.method === 'tools/call'
      ? { result: { isError: true, content: [{ type: 'text', text }] } }
      : { error: { code: SERVER_ERROR, message: text } }),
  };
  response
    .writeHead(200, { 'content-type': 'application/json' })
    .end(JSON.stringify(reply));
};

const parse = (body: Buffer): Message | null => {
  try {
    return JSON.parse(body.toString()) as Message;
  } catch {
    return null;
  }
};
