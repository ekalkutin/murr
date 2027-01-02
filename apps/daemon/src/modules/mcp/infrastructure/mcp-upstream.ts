import { request as requestHttp, type IncomingMessage } from 'node:http';
import { request as requestHttps } from 'node:https';

import { Injectable } from '@nestjs/common';

import { McpServers } from '../application/mcp-servers.js';
import { McpTokens } from '../application/mcp-tokens.js';
import { hasOwnKey, type McpUrlServer } from '../domain/mcp-server.js';

export const UpstreamProblem = {
  SignInNeeded: 'sign-in-needed',
  /** Вход есть, но сервис не отвечает, и продлить его нечем. */
  SignInUnavailable: 'sign-in-unavailable',
  KeyRefused: 'key-refused',
  Unreachable: 'unreachable',
  /** Сервер отправляет на другой адрес. */
  Moved: 'moved',
} as const;
export type UpstreamProblem =
  (typeof UpstreamProblem)[keyof typeof UpstreamProblem];

/** Ответа, который можно отдать агенту, нет. */
export class UpstreamException extends Error {
  constructor(
    public readonly problem: UpstreamProblem,
    options?: ErrorOptions,
  ) {
    super(problem, options);
  }
}

export type UpstreamRequest = Readonly<{
  method: string;
  headers: Readonly<Record<string, string>>;
  body?: Buffer;
  signal?: AbortSignal;
}>;

const UNAUTHORIZED = 401;
const CONNECT_TIMEOUT_MS = 15_000;

/** Запросы к серверам по адресу: добавляет ключи и продлевает вход. */
@Injectable()
export class McpUpstream {
  constructor(
    private readonly servers: McpServers,
    private readonly tokens: McpTokens,
  ) {}

  public async request(
    server: McpUrlServer,
    request: UpstreamRequest,
  ): Promise<IncomingMessage> {
    const response = await this.requestWithToken(server, request);
    const { statusCode = 0 } = response;
    if (statusCode >= 300 && statusCode < 400) {
      response.destroy();
      throw new UpstreamException(UpstreamProblem.Moved);
    }
    return response;
  }

  private async requestWithToken(
    server: McpUrlServer,
    request: UpstreamRequest,
  ): Promise<IncomingMessage> {
    const token = await this.tokens.current(server.id);
    const response = await send(server, request, token);
    if (response.statusCode !== UNAUTHORIZED) return response;
    response.destroy();
    if (!token) throw this.refused(server, response);

    const next = await this.tokens
      .replace(server.id, token)
      .catch((error: unknown) => {
        throw new UpstreamException(UpstreamProblem.SignInUnavailable, {
          cause: error,
        });
      });
    if (!next) throw new UpstreamException(UpstreamProblem.SignInNeeded);

    // До работы дело не дошло, поэтому повторить можно.
    const repeated = await send(server, request, next);
    if (repeated.statusCode !== UNAUTHORIZED) return repeated;
    repeated.destroy();
    this.tokens.end(server.id, next);
    throw new UpstreamException(UpstreamProblem.SignInNeeded);
  }

  private refused(
    { id, connection }: McpUrlServer,
    { headers }: IncomingMessage,
  ): UpstreamException {
    const hasAuthorization = connection.headers.some(
      ({ name }) => name.toLowerCase() === 'authorization',
    );
    const asksToSignIn = /^bearer\b/i.test(headers['www-authenticate'] ?? '');
    if (hasAuthorization || (hasOwnKey(connection) && !asksToSignIn))
      return new UpstreamException(UpstreamProblem.KeyRefused);
    this.servers.askToSignIn(id);
    return new UpstreamException(UpstreamProblem.SignInNeeded);
  }
}

/**
 * Не `fetch`: он обрывает ответ, в котором пять минут ничего не было, а
 * инструмент может работать и дольше. Ещё он сам ходит по перенаправлениям.
 */
export const send = (
  { connection }: McpUrlServer,
  { method, headers, body, signal }: UpstreamRequest,
  token: string | null = null,
): Promise<IncomingMessage> => {
  const url = new URL(connection.url);
  for (const { name, value } of connection.query)
    url.searchParams.append(name, value);

  return new Promise((resolve, reject) => {
    const start = url.protocol === 'https:' ? requestHttps : requestHttp;
    const outgoing = start(url, {
      method,
      // Сервер мог закрыть соединение, которое ждёт в общем пуле.
      agent: false,
      headers: {
        ...Object.fromEntries(
          connection.headers.map(({ name, value }) => [
            name.toLowerCase(),
            value,
          ]),
        ),
        ...headers,
        ...(body && { 'content-length': String(body.length) }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      signal,
    });
    const connecting = setTimeout(
      () => outgoing.destroy(new Error('no connection in time')),
      CONNECT_TIMEOUT_MS,
    );
    outgoing.on('socket', (socket) =>
      socket.once('connect', () => clearTimeout(connecting)),
    );
    outgoing.on('close', () => clearTimeout(connecting));
    outgoing.on('response', resolve);
    outgoing.on('error', (error) =>
      reject(
        new UpstreamException(UpstreamProblem.Unreachable, { cause: error }),
      ),
    );
    outgoing.end(body);
  });
};
