import { Injectable, Logger } from '@nestjs/common';
import { map } from 'rxjs';

import {
  ChatsErrorCode,
  type SaveMcpServerDto,
  type StartMcpSignInDto,
} from '@murr/contracts/daemon/chats';

import {
  McpConnections,
  McpException,
  McpServers,
  McpSignIns,
  toDto,
} from '../../../mcp/index.js';
import { CommandRejected } from '../../application/exceptions/index.js';
import { MachineMcpServers } from '../../application/ports/index.js';

@Injectable()
export class MachineMcpServersImpl extends MachineMcpServers {
  public override readonly changes;
  private readonly logger = new Logger('Chats');

  constructor(
    private readonly servers: McpServers,
    private readonly signIns: McpSignIns,
    private readonly connections: McpConnections,
  ) {
    super();
    this.changes = servers.changes.pipe(map((all) => all.map(toDto)));
  }

  public override list() {
    return this.explain(async () => this.servers.list().map(toDto));
  }

  public override save(server: SaveMcpServerDto) {
    return this.explain(async () => toDto(this.signIns.save(server)));
  }

  public override remove(serverId: string) {
    return this.explain(async () => this.signIns.remove(serverId));
  }

  public override check(serverId: string) {
    return this.explain(async () => {
      this.servers.list();
      const server = this.servers.find(serverId);
      if (!server) throw new McpException(ChatsErrorCode.McpServerNotFound);
      return this.connections.check(server);
    });
  }

  public override startSignIn(request: StartMcpSignInDto) {
    return this.explain(() => this.signIns.start(request));
  }

  public override finishSignIn(query: string) {
    return this.explain(async () => toDto(await this.signIns.finish(query)));
  }

  public override signOut(serverId: string) {
    return this.explain(async () => toDto(this.signIns.signOut(serverId)));
  }

  private async explain<Result>(
    action: () => Promise<Result>,
  ): Promise<Result> {
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof McpException)) throw error;
      this.logger.warn(error.message);
      throw new CommandRejected(error.code);
    }
  }
}
