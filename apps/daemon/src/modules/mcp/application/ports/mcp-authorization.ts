import type { McpSignIn, McpUrlServer } from '../../domain/mcp-server.js';

/** Чего сервер просит в ответе `401`. */
export type SignInChallenge = Readonly<{
  metadataUrl: string | null;
  scope: string | null;
}>;

export type StartSignInOptions = Readonly<{
  server: McpUrlServer;
  challenge: SignInChallenge;
  returnUrl: string;
  state: string;
}>;

/** Вход, который ждёт ответа страницы сервиса. */
export type PendingSignIn = Readonly<{
  /** Страница сервиса. */
  url: string;
  /** Бросает `McpException`. Если сервис не ответил, можно повторить. */
  finish: (code: string, issuer: string | null) => Promise<McpSignIn>;
}>;

/** Сервис больше не продлевает вход. */
export class SignInEnded extends Error {}

/** Вход в MCP-серверы по OAuth. */
export abstract class McpAuthorization {
  public abstract start(options: StartSignInOptions): Promise<PendingSignIn>;
  /** Бросает `SignInEnded`, остальные ошибки временные. */
  public abstract renew(signIn: McpSignIn): Promise<McpSignIn>;
  /** Если сервис не отвечает, токен просто доживёт своё. */
  public abstract revoke(signIn: McpSignIn): Promise<void>;
}
