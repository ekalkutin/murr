import { randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { Injectable } from '@nestjs/common';

import {
  ChatsErrorCode,
  createMcpSignInState,
  MCP_CALLBACK_PATH,
  MCP_LOOPBACK_RETURN_URL,
  type McpReturnDto,
  type SaveMcpServerDto,
  type StartMcpSignInDto,
} from '@murr/contracts/daemon/chats';

import type {
  McpServer,
  McpSignIn,
  McpUrlServer,
} from '../domain/mcp-server.js';
import { McpException } from '../domain/mcp.exception.js';

import { McpServers } from './mcp-servers.js';
import {
  McpAuthorization,
  McpConnections,
  ReturnListener,
  type PendingSignIn,
} from './ports/index.js';

const LIFETIME_MS = 10 * 60_000;
const ATTEMPTS_MAX_COUNT = 20;

type Attempt = Readonly<{
  server: McpUrlServer;
  pending: PendingSignIn;
  isLoopback: boolean;
}> & {
  /** Ответ, который уже получили: команду могут прислать ещё раз. */
  result?: Promise<McpServer>;
};

/** Вход в серверы и всё, после чего он заканчивается. */
@Injectable()
export class McpSignIns {
  private readonly attempts = new Map<string, Attempt>();

  constructor(
    private readonly servers: McpServers,
    private readonly authorization: McpAuthorization,
    private readonly connections: McpConnections,
    private readonly listener: ReturnListener,
  ) {}

  /** Возвращает адрес страницы сервиса. */
  public async start(request: StartMcpSignInDto): Promise<string> {
    const server = this.provide(request.serverId);
    const state = createMcpSignInState(
      this.servers.machineId,
      randomBytes(32).toString('base64url'),
    );
    const pending = await this.authorization.start({
      server,
      challenge: await this.connections.challengeOf(server),
      returnUrl: toReturnUrl(request.return),
      state,
    });

    const isLoopback = request.return.to === 'loopback';
    this.remember(state, { server, pending, isLoopback });
    if (isLoopback)
      this.listener.open((query) =>
        this.finish(query).then(
          () => true,
          () => false,
        ),
      );
    return pending.url;
  }

  /** `query` приходит со страницы возврата или из адреса, который вставили. */
  public finish(query: string): Promise<McpServer> {
    const answer = new URLSearchParams(
      query.slice(query.indexOf('?') + 1).split('#')[0],
    );
    const attempt = this.attempts.get(answer.get('state') ?? '');
    if (!attempt)
      return Promise.reject(new McpException(ChatsErrorCode.McpSignInUnknown));

    attempt.result ??= this.complete(attempt, answer).catch(
      (error: unknown) => {
        if (isTemporary(error)) attempt.result = undefined;
        throw error;
      },
    );
    return attempt.result;
  }

  public signOut(serverId: string): McpServer {
    const server = this.provide(serverId);
    this.revokeAfter(serverId, () => this.servers.setSignIn(serverId, null));
    return this.servers.find(serverId) ?? server;
  }

  public save(request: SaveMcpServerDto): McpServer {
    return this.revokeAfter(request.serverId, () => this.servers.save(request));
  }

  public remove(serverId: string): void {
    this.revokeAfter(serverId, () => this.servers.remove(serverId));
  }

  private async complete(
    { server, pending }: Attempt,
    answer: URLSearchParams,
  ): Promise<McpServer> {
    const code = answer.get('code');
    if (!code) throw new McpException(ChatsErrorCode.McpSignInRefused);

    const signIn = await pending.finish(code, answer.get('iss'));
    // Пока пользователь входил, адрес или приложение могли стать другими.
    if (!isSameService(server, this.servers.findUrl(server.id))) {
      void this.authorization.revoke(signIn);
      throw new McpException(ChatsErrorCode.McpSignInUnknown);
    }
    return this.revokeAfter(server.id, () => {
      this.servers.setSignIn(server.id, signIn);
      return this.provide(server.id);
    });
  }

  /** Сначала машина забывает вход сама, а сервис может и не ответить. */
  private revokeAfter<Result>(serverId: string, change: () => Result): Result {
    const before = this.signInTo(serverId);
    const result = change();
    if (before && this.signInTo(serverId) !== before)
      void this.authorization.revoke(before);
    return result;
  }

  private signInTo(serverId: string): McpSignIn | null {
    return this.servers.findUrl(serverId)?.connection.signIn ?? null;
  }

  private provide(serverId: string): McpUrlServer {
    this.servers.list();
    const server = this.servers.findUrl(serverId);
    if (!server) throw new McpException(ChatsErrorCode.McpServerNotFound);
    return server;
  }

  private remember(state: string, attempt: Attempt): void {
    const [oldest] = this.attempts.keys();
    if (oldest && this.attempts.size >= ATTEMPTS_MAX_COUNT) this.drop(oldest);
    this.attempts.set(state, attempt);
    setTimeout(() => this.drop(state), LIFETIME_MS).unref();
  }

  private drop(state: string): void {
    this.attempts.delete(state);
    const isStillWaiting = this.attempts
      .values()
      .some(({ isLoopback }) => isLoopback);
    if (!isStillWaiting) this.listener.close();
  }
}

const toReturnUrl = (to: McpReturnDto): string =>
  to.to === 'web' ? to.origin + MCP_CALLBACK_PATH : MCP_LOOPBACK_RETURN_URL;

const isTemporary = (error: unknown): boolean =>
  error instanceof McpException &&
  error.code === ChatsErrorCode.McpSignInUnavailable;

const isSameService = (
  { connection: before }: McpUrlServer,
  now: McpUrlServer | null,
): boolean =>
  !!now &&
  now.connection.url === before.url &&
  isDeepStrictEqual(now.connection.app, before.app);
