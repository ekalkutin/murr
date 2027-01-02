import { Injectable, Logger } from '@nestjs/common';

import type { McpSignIn } from '../domain/mcp-server.js';

import { McpServers } from './mcp-servers.js';
import { McpAuthorization, SignInEnded } from './ports/index.js';

/** Токены, которые нужны запросам к серверам. Продлевает их сам. */
@Injectable()
export class McpTokens {
  private readonly logger = new Logger('MCP');
  /**
   * Токен для продления часто одноразовый: второй запрос с ним сервис счёл бы
   * кражей и закончил вход. Поэтому на всех один запрос.
   */
  private readonly renewals = new Map<McpSignIn, Promise<void>>();

  constructor(
    private readonly servers: McpServers,
    private readonly authorization: McpAuthorization,
  ) {}

  /** `null`, если входа нет. */
  public async current(serverId: string): Promise<string | null> {
    const signIn = this.signInTo(serverId);
    const isOld = signIn?.renewAt && signIn.renewAt < Date.now();
    if (isOld && signIn.refreshToken)
      // Прежний токен ещё немного действует.
      await this.renew(signIn).catch((error: unknown) =>
        this.logger.warn(`Could not renew a sign-in yet: ${error}`),
      );
    return this.signInTo(serverId)?.accessToken ?? null;
  }

  /**
   * Токен вместо того, который сервер не принял. `null`, если вход закончился.
   * Бросает ошибку, если сервис не ответил: вход при этом остаётся.
   */
  public async replace(
    serverId: string,
    refused: string,
  ): Promise<string | null> {
    const signIn = this.signInTo(serverId);
    if (signIn?.accessToken === refused) await this.renew(signIn);
    return this.signInTo(serverId)?.accessToken ?? null;
  }

  /** Сервер не принял даже новый токен. */
  public end(serverId: string, refused: string): void {
    const signIn = this.signInTo(serverId);
    if (signIn?.accessToken === refused) this.servers.endSignIn(signIn);
  }

  private signInTo(serverId: string): McpSignIn | null {
    return this.servers.findUrl(serverId)?.connection.signIn ?? null;
  }

  private renew(signIn: McpSignIn): Promise<void> {
    let renewal = this.renewals.get(signIn);
    if (!renewal) {
      renewal = this.renewOnce(signIn).finally(() =>
        this.renewals.delete(signIn),
      );
      this.renewals.set(signIn, renewal);
    }
    return renewal;
  }

  private async renewOnce(signIn: McpSignIn): Promise<void> {
    try {
      if (!signIn.refreshToken) throw new SignInEnded();
      const renewed = await this.authorization.renew(signIn);
      // Пока ждали ответа, пользователь мог выйти.
      if (!this.servers.renewSignIn(signIn, renewed))
        void this.authorization.revoke(renewed);
    } catch (error) {
      if (!(error instanceof SignInEnded)) throw error;
      this.servers.endSignIn(signIn);
    }
  }
}
