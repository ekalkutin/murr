import {
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
  createMcpSignInState,
  McpCheckResult,
  McpConnectionType,
  McpSignInStatus,
  type ChatCommandDto,
  type ChatEventDto,
  type McpConnectionDto,
  type McpServerCheckedDto,
  type McpServerDto,
  type NewMcpConnectionDto,
  type SaveMcpServerDto,
  type StartMcpSignInDto,
} from '@murr/contracts/daemon/chats';

const CHECK_MS = 1200;

const TOOLS = [
  {
    name: 'search',
    description:
      'Ищет по страницам, базам и комментариям рабочего пространства.',
  },
  { name: 'fetch', description: 'Открывает страницу или базу по адресу.' },
  { name: 'create-pages', description: 'Создаёт одну или несколько страниц.' },
  { name: 'get-self', description: null },
];

const PROGRAM_ERROR = `npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/@shop%2fmcp-server-with-a-long-name - Not found
npm error 404  '@shop/mcp-server-with-a-long-name@latest' is not in this registry.
npm error A complete log of this run can be found in: /home/murr/.npm/_logs/2026-07-01T10_00_00_000Z-debug-0.log`;

type McpCommandDto = Extract<
  ChatCommandDto,
  { command: `${string}-mcp-${string}` }
>;

const serverOf = (
  number: number,
  name: string,
  agentIds: string[],
  connection: McpConnectionDto,
): McpServerDto => ({
  id: `5e7c0000-0000-4000-8000-00000000000${number}`,
  name,
  agentIds,
  connection,
});

const addressOf = (
  url: string,
  rest: Partial<Extract<McpConnectionDto, { type: 'url' }>> = {},
): McpConnectionDto => ({
  type: McpConnectionType.Url,
  url,
  query: [],
  headers: [],
  app: null,
  signIn: McpSignInStatus.NotNeeded,
  ...rest,
});

export const mcpServersOf = (agentId: string): McpServerDto[] => [
  serverOf(
    1,
    'linear',
    [agentId],
    addressOf('https://mcp.linear.app/mcp', {
      signIn: McpSignInStatus.SignedIn,
    }),
  ),
  serverOf(
    2,
    'notion',
    [agentId],
    addressOf('https://mcp.notion.com/mcp', { signIn: McpSignInStatus.Needed }),
  ),
  serverOf(
    3,
    'github',
    [],
    addressOf('https://api.githubcopilot.com/mcp/', {
      signIn: McpSignInStatus.Needed,
    }),
  ),
  serverOf(4, 'files', [agentId], {
    type: McpConnectionType.Command,
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', '/home/murr/Docs'],
    env: [],
  }),
  serverOf(5, 'shop', [], {
    type: McpConnectionType.Command,
    command: 'npx',
    args: ['-y', '@shop/mcp-server-with-a-long-name'],
    env: ['SHOP_API_KEY'],
  }),
  serverOf(
    6,
    'figma',
    [],
    addressOf('https://mcp.figma.com/mcp', { signIn: McpSignInStatus.Needed }),
  ),
];

export class MockMcp {
  readonly #machineId: string;
  #servers: McpServerDto[];

  constructor(machineId: string, servers: McpServerDto[]) {
    this.#machineId = machineId;
    this.#servers = servers;
  }

  get servers(): McpServerDto[] {
    return this.#servers;
  }

  answer(command: McpCommandDto): ChatEventDto | ChatsErrorCode {
    const commandId = command.id;
    switch (command.command) {
      case ChatCommand.ListMcpServers:
        return {
          event: ChatEvent.McpServersListed,
          data: { commandId, servers: this.#servers },
        };
      case ChatCommand.SaveMcpServer:
        return this.#save(commandId, command.data);
      case ChatCommand.RemoveMcpServer:
        this.#servers = this.#servers.filter(
          ({ id }) => id !== command.data.serverId,
        );
        return { event: ChatEvent.McpServerRemoved, data: { commandId } };
      case ChatCommand.CheckMcpServer:
        return this.#check(commandId, command.data.serverId);
      case ChatCommand.StartMcpSignIn:
        return this.#startSignIn(commandId, command.data);
      case ChatCommand.FinishMcpSignIn: {
        const answer = new URLSearchParams(command.data.query);
        const serverId = answer.get('state')?.split('.')[1];
        if (answer.has('error')) return ChatsErrorCode.McpSignInRefused;
        return this.#signIn(commandId, serverId, McpSignInStatus.SignedIn);
      }
      case ChatCommand.SignOutMcpServer: {
        const { serverId } = command.data;
        return this.#signIn(commandId, serverId, McpSignInStatus.Needed);
      }
    }
  }

  delayMsOf({ command }: McpCommandDto): number {
    return command === ChatCommand.CheckMcpServer ? CHECK_MS : 0;
  }

  #find(serverId: string | undefined): McpServerDto | undefined {
    return this.#servers.find(({ id }) => id === serverId);
  }

  #put(commandId: string, server: McpServerDto): ChatEventDto {
    this.#servers = this.#find(server.id)
      ? this.#servers.map((known) => (known.id === server.id ? server : known))
      : [...this.#servers, server];
    return { event: ChatEvent.McpServerUpdated, data: { commandId, server } };
  }

  #save(
    commandId: string,
    { serverId, name, agentIds, connection }: SaveMcpServerDto,
  ): ChatEventDto | ChatsErrorCode {
    if (this.#servers.some((it) => it.name === name && it.id !== serverId))
      return ChatsErrorCode.McpNameTaken;
    return this.#put(commandId, {
      id: serverId,
      name,
      agentIds,
      connection: this.#saved(connection, this.#find(serverId)?.connection),
    });
  }

  #saved(
    connection: NewMcpConnectionDto,
    former: McpConnectionDto | undefined,
  ): McpConnectionDto {
    const namesOf = (secrets: { name: string }[]) =>
      secrets.map(({ name }) => name);
    if (connection.type === McpConnectionType.Command)
      return { ...connection, env: namesOf(connection.env) };
    const { type, url, query, headers, app } = connection;
    const isKept = former?.type === type && former.url === url;
    return {
      type,
      url,
      query: namesOf(query),
      headers: namesOf(headers),
      app: app && { clientId: app.clientId, hasSecret: !!app.clientSecret },
      signIn: isKept ? former.signIn : this.#firstSignIn(url),
    };
  }

  #firstSignIn(url: string): McpSignInStatus {
    return /notion|linear|github|figma/.test(url)
      ? McpSignInStatus.Needed
      : McpSignInStatus.NotNeeded;
  }

  #check(commandId: string, serverId: string): ChatEventDto | ChatsErrorCode {
    const server = this.#find(serverId);
    if (!server) return ChatsErrorCode.McpServerNotFound;
    return {
      event: ChatEvent.McpServerChecked,
      data: { commandId, ...this.#resultOf(server.connection) },
    };
  }

  #resultOf(
    connection: McpConnectionDto,
  ): Omit<McpServerCheckedDto, 'commandId'> {
    const failed = (result: McpCheckResult, details: string | null = null) => ({
      result,
      tools: [],
      details,
    });
    if (connection.type === McpConnectionType.Command) {
      if (!['npx', 'uvx', 'node'].includes(connection.command))
        return failed(McpCheckResult.CommandNotFound);
      if (connection.args.some((argument) => argument.includes('shop')))
        return failed(McpCheckResult.Failed, PROGRAM_ERROR);
    } else {
      if (connection.url.includes('down'))
        return failed(McpCheckResult.Unreachable);
      if (connection.headers.length) return failed(McpCheckResult.KeyRefused);
    }
    return { result: McpCheckResult.Works, tools: TOOLS, details: null };
  }

  #startSignIn(
    commandId: string,
    { serverId, return: back }: StartMcpSignInDto,
  ): ChatEventDto | ChatsErrorCode {
    const connection = this.#find(serverId)?.connection;
    if (connection?.type !== McpConnectionType.Url)
      return ChatsErrorCode.McpServerNotFound;
    if (connection.url.includes('github') && !connection.app)
      return ChatsErrorCode.McpAppNeeded;
    if (connection.url.includes('figma') && back.to === 'web')
      return ChatsErrorCode.McpReturnRefused;
    const state = createMcpSignInState(this.#machineId, serverId);
    const url =
      back.to === 'web'
        ? `${back.origin}/mcp-callback?code=mock&state=${state}`
        : `https://example.com/authorize?state=${state}`;
    return { event: ChatEvent.McpSignInStarted, data: { commandId, url } };
  }

  #signIn(
    commandId: string,
    serverId: string | undefined,
    signIn: McpSignInStatus,
  ): ChatEventDto | ChatsErrorCode {
    const server = this.#find(serverId);
    if (server?.connection.type !== McpConnectionType.Url)
      return ChatsErrorCode.McpSignInUnknown;
    return this.#put(commandId, {
      ...server,
      connection: { ...server.connection, signIn },
    });
  }
}
