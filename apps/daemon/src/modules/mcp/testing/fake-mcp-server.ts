import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

type Answer = Readonly<{
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}>;

type Grant = { isActive: boolean; isRenewable: boolean };
type Token = { grant: Grant; clientId: string };
type Code = {
  challenge: string;
  clientId: string;
  redirectUri: string;
  isRenewable: boolean;
};

const TOOLS = [
  {
    name: 'secret_word',
    description: 'Returns the secret word',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'delete_order',
    description: 'Deletes an order',
    inputSchema: {
      type: 'object',
      properties: { orderId: { type: 'string' }, reason: { type: 'string' } },
    },
  },
  {
    name: 'wait',
    description: 'Answers when it is told to',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
];

/**
 * MCP-сервер и его сервис входа. Токен для продления одноразовый: повтор
 * заканчивает вход, как того требует OAuth 2.1.
 */
export class FakeMcpServer {
  public readonly requests: {
    url: string;
    headers: IncomingHttpHeaders;
    tool: string | null;
  }[] = [];
  public readonly clients = new Map<string, { client_secret?: string }>();
  public readonly settings = {
    lifetimeSeconds: 3600,
    isServiceDown: false,
    registrationStatus: 201,
    hasRegistration: true,
    hasPkce: true,
    /**
     * Токен для продления не меняется, и даёт его сервис только по
     * `access_type=offline`, а со второго раза — ещё и по `prompt=consent`.
     */
    isLikeGoogle: false,
    /** Вместо ответов на запросы MCP. */
    answer: null as Answer | null,
  };
  public renewals = 0;
  public reuses = 0;
  public revocations = 0;
  public finishWaiting = () => {};
  /** Сервис входа отвечает только после этого. */
  public serviceIsReady: Promise<void> = Promise.resolve();
  private readonly grants = new Set<Grant>();
  private readonly knownClients = new Set<string>();
  private readonly codes = new Map<string, Code>();
  private readonly accessTokens = new Map<string, Token & { until: number }>();
  private readonly refreshTokens = new Map<
    string,
    Token & { isUsed: boolean }
  >();
  private readonly server = createServer((request, response) => {
    void this.handle(request, response);
  });

  /** `key` — заголовок `X-Key`, без которого сервер не отвечает. */
  constructor(private readonly access: 'sign-in' | 'open' | { key: string }) {}

  public async start(): Promise<this> {
    this.server.listen(0, '127.0.0.1');
    await once(this.server, 'listening');
    return this;
  }

  public stop(): void {
    this.server.closeAllConnections();
    this.server.close();
  }

  public get origin(): string {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  public get url(): string {
    return `${this.origin}/mcp`;
  }

  public endSignIns(): void {
    for (const grant of this.grants) grant.isActive = false;
  }

  /** Пользователь разрешил доступ. Возвращает адрес, на который вернётся браузер. */
  public allow(signInUrl: string, code: string = randomUUID()): URL {
    const query = new URL(signInUrl).searchParams;
    const redirectUri = query.get('redirect_uri')!;
    const clientId = query.get('client_id')!;
    const isRenewable =
      !this.settings.isLikeGoogle ||
      (query.get('access_type') === 'offline' &&
        (!this.knownClients.has(clientId) ||
          query.get('prompt') === 'consent'));
    this.knownClients.add(clientId);
    this.codes.set(code, {
      redirectUri,
      clientId,
      isRenewable,
      challenge: query.get('code_challenge')!,
    });
    const url = new URL(redirectUri);
    url.searchParams.set('code', code);
    url.searchParams.set('state', query.get('state')!);
    url.searchParams.set('iss', this.origin);
    return url;
  }

  private async handle(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    const { pathname } = new URL(request.url!, this.origin);
    const body = await text(request);
    const { status, ...answer } =
      pathname === '/mcp'
        ? await this.answerMcp(request, body)
        : await this.answerService(request, pathname, body);
    response
      .writeHead(status, {
        'content-type': 'application/json',
        ...answer.headers,
      })
      .end(answer.body === undefined ? '' : JSON.stringify(answer.body));
  }

  private async answerService(
    request: IncomingMessage,
    path: string,
    body: string,
  ): Promise<Answer> {
    const { settings, origin } = this;
    switch (path) {
      case '/metadata':
        return {
          status: 200,
          body: { resource: this.url, authorization_servers: [origin] },
        };
      case '/.well-known/oauth-authorization-server':
        return {
          status: 200,
          body: {
            issuer: origin,
            authorization_endpoint: `${origin}/authorize`,
            token_endpoint: `${origin}/token`,
            revocation_endpoint: `${origin}/revoke`,
            ...(settings.hasRegistration && {
              registration_endpoint: `${origin}/register`,
            }),
            ...(settings.hasPkce && {
              code_challenge_methods_supported: ['S256'],
            }),
            response_types_supported: ['code'],
            token_endpoint_auth_methods_supported: [
              'none',
              'client_secret_basic',
            ],
            scopes_supported: settings.isLikeGoogle
              ? ['orders']
              : ['orders', 'offline_access'],
            authorization_response_iss_parameter_supported: true,
          },
        };
      case '/register': {
        const { registrationStatus: status } = settings;
        if (status !== 201)
          return { status, body: { error: 'invalid_redirect_uri' } };
        const clientId = randomUUID();
        this.clients.set(clientId, {});
        return { status, body: { ...JSON.parse(body), client_id: clientId } };
      }
      case '/token':
        if (settings.isServiceDown) return { status: 503 };
        {
          const answer = this.answerToken(request, new URLSearchParams(body));
          await this.serviceIsReady;
          return answer;
        }
      case '/revoke': {
        const token = new URLSearchParams(body).get('token') ?? '';
        const { grant } = this.refreshTokens.get(token) ?? {};
        if (grant) grant.isActive = false;
        this.revocations++;
        return { status: 200 };
      }
      default:
        return { status: 404 };
    }
  }

  private answerToken(request: IncomingMessage, form: URLSearchParams): Answer {
    const basic = /^Basic (.+)$/.exec(request.headers.authorization ?? '')?.[1];
    const [basicId, secret] = basic ? atob(basic).split(':') : [];
    const clientId = form.get('client_id') ?? basicId ?? '';
    const client = this.clients.get(clientId);
    if (!client || client.client_secret !== secret)
      return { status: 401, body: { error: 'invalid_client' } };

    const refused = { status: 400, body: { error: 'invalid_grant' } };
    if (form.get('grant_type') === 'refresh_token') {
      const token = this.refreshTokens.get(form.get('refresh_token') ?? '');
      if (token?.isUsed) {
        this.reuses++;
        token.grant.isActive = false;
      }
      if (!token?.grant.isActive) return refused;
      this.renewals++;
      if (this.settings.isLikeGoogle) return this.issue(token, false);
      token.isUsed = true;
      return this.issue(token);
    }

    const code = this.codes.get(form.get('code') ?? '');
    const challenge = createHash('sha256')
      .update(form.get('code_verifier') ?? '')
      .digest('base64url');
    this.codes.delete(form.get('code') ?? '');
    if (
      code?.challenge !== challenge ||
      code.clientId !== clientId ||
      code.redirectUri !== form.get('redirect_uri') ||
      form.get('resource') !== this.url
    )
      return refused;
    const { isRenewable } = code;
    const grant = { isActive: true, isRenewable };
    this.grants.add(grant);
    return this.issue({ grant, clientId });
  }

  private issue(
    { grant, clientId }: Token,
    canRenew = grant.isRenewable,
  ): Answer {
    const { lifetimeSeconds } = this.settings;
    const access = `access-${randomUUID()}`;
    const refresh = canRenew ? `refresh-${randomUUID()}` : undefined;
    const until = Date.now() + lifetimeSeconds * 1000;
    this.accessTokens.set(access, { grant, clientId, until });
    if (refresh)
      this.refreshTokens.set(refresh, { grant, clientId, isUsed: false });
    return {
      status: 200,
      body: {
        access_token: access,
        refresh_token: refresh,
        token_type: 'Bearer',
        expires_in: lifetimeSeconds,
      },
    };
  }

  private async answerMcp(
    request: IncomingMessage,
    body: string,
  ): Promise<Answer> {
    const message = body ? JSON.parse(body) : {};
    const isCall = message.method === 'tools/call';
    this.requests.push({
      url: request.url!,
      headers: request.headers,
      tool: isCall ? message.params.name : null,
    });
    if (this.settings.answer) return this.settings.answer;
    if (!this.isAllowed(request)) return this.refusal();
    if (request.method !== 'POST') return { status: 405 };
    if (message.id === undefined) return { status: 202 };

    const reply = (result: object): Answer => ({
      status: 200,
      body: { jsonrpc: '2.0', id: message.id, result },
    });
    switch (message.method) {
      case 'initialize':
        return reply({
          protocolVersion: '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'fake', version: '1' },
        });
      case 'tools/list':
        return reply({ tools: TOOLS });
      case 'tools/call':
        if (message.params.name === 'wait')
          await new Promise<void>((resolve) => (this.finishWaiting = resolve));
        return reply({ content: [{ type: 'text', text: 'pineapple' }] });
      default:
        return {
          status: 200,
          body: {
            jsonrpc: '2.0',
            id: message.id,
            error: { code: -32601, message: 'Method not found' },
          },
        };
    }
  }

  private isAllowed({ headers }: IncomingMessage): boolean {
    if (this.access === 'open') return true;
    if (this.access !== 'sign-in') return headers['x-key'] === this.access.key;
    const token = headers.authorization?.replace('Bearer ', '') ?? '';
    const known = this.accessTokens.get(token);
    return !!known?.grant.isActive && known.until > Date.now();
  }

  private refusal(): Answer {
    return {
      status: 401,
      headers:
        this.access === 'sign-in'
          ? {
              'www-authenticate': `Bearer resource_metadata="${this.origin}/metadata", scope="orders"`,
            }
          : {},
    };
  }
}
