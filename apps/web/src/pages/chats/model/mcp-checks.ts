import {
  McpConnectionType,
  McpSignInStatus,
  type ChatsErrorCode,
  type McpServerCheckedDto,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';

import { refusalCode } from './agent-requests';

export type McpCheckAnswer =
  | Pick<McpServerCheckedDto, 'result' | 'tools' | 'details'>
  | { refusal: ChatsErrorCode };

type Check = {
  /** What is checked: after a change the answer says nothing. */
  connection: string;
  /** `null` until the machine answers. */
  answer: McpCheckAnswer | null;
};

type Checks = Readonly<Record<string, Check>>;

/** A check of a command starts a program on the machine. */
const AT_ONCE = 3;

const needsSignIn = ({ connection }: McpServerDto): boolean =>
  connection.type === McpConnectionType.Url &&
  connection.signIn === McpSignInStatus.Needed;

const isOf = (check: Check | undefined, server: McpServerDto): boolean =>
  check?.connection === JSON.stringify(server.connection);

/** Checks every server once, and again when its connection changes. */
export class McpChecks {
  private checks: Checks = {};
  private servers: McpServerDto[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly ask: (serverId: string) => Promise<McpCheckAnswer>;

  constructor(ask: (serverId: string) => Promise<McpCheckAnswer>) {
    this.ask = ask;
  }

  public readonly get = (): Checks => this.checks;

  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public readonly cover = (servers: McpServerDto[]): void => {
    this.servers = servers;
    this.checkNext();
  };

  public readonly check = async (server: McpServerDto): Promise<void> => {
    const started: Check = {
      connection: JSON.stringify(server.connection),
      answer: null,
    };
    this.put(server.id, started);
    const answer = await this.ask(server.id).catch((error: unknown) => ({
      refusal: refusalCode(error),
    }));
    // Otherwise a newer check has taken its place.
    if (this.checks[server.id] === started)
      this.put(server.id, { ...started, answer });
    this.checkNext();
  };

  /** `null` while there is no answer about the server as it is now. */
  public static answerOf(
    checks: Checks,
    server: McpServerDto,
  ): McpCheckAnswer | null {
    const check = checks[server.id];
    return check && isOf(check, server) ? check.answer : null;
  }

  private checkNext(): void {
    const running = this.servers.filter(
      ({ id }) => this.checks[id]?.answer === null,
    ).length;
    this.servers
      .filter(
        (server) =>
          !needsSignIn(server) && !isOf(this.checks[server.id], server),
      )
      .slice(0, Math.max(0, AT_ONCE - running))
      .forEach((server) => void this.check(server));
  }

  private put(serverId: string, check: Check): void {
    this.checks = { ...this.checks, [serverId]: check };
    for (const listener of this.listeners) listener();
  }
}
