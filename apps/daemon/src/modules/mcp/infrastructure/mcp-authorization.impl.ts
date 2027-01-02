import {
  checkResourceAllowed,
  discoverOAuthServerInfo,
  exchangeAuthorization,
  InsecureTokenEndpointError,
  IssuerMismatchError,
  OAuthError,
  OAuthErrorCode,
  refreshAuthorization,
  registerClient,
  RegistrationRejectedError,
  resourceUrlFromServerUrl,
  selectClientAuthMethod,
  startAuthorization,
  type AuthorizationServerMetadata,
  type OAuthTokens,
} from '@modelcontextprotocol/client';
import { Logger } from '@nestjs/common';

import {
  ChatsErrorCode,
  MCP_LOOPBACK_RETURN_URL,
} from '@murr/contracts/daemon/chats';

import {
  McpAuthorization,
  SignInEnded,
  type PendingSignIn,
  type StartSignInOptions,
} from '../application/ports/index.js';
import type { McpSignIn, McpUrlConnection } from '../domain/mcp-server.js';
import { McpException } from '../domain/mcp.exception.js';

const TIMEOUT_MS = 30_000;
const EARLY_RENEWAL_MAX_MS = 60_000;
const TOO_MANY_REQUESTS = 429;
const OFFLINE_ACCESS = 'offline_access';
const GOOGLE_SIGN_IN_ORIGIN = 'https://accounts.google.com';
/** С ним вход чаще живёт дольше, чем один токен. */
const GRANT_TYPES = ['authorization_code', 'refresh_token'];

type Client = McpSignIn['client'];
type Service = Readonly<{
  metadata: AuthorizationServerMetadata;
  resource: string | null;
  scope: string | undefined;
}>;

export class McpAuthorizationImpl extends McpAuthorization {
  private readonly logger = new Logger('MCP');

  constructor(private readonly googleOrigin = GOOGLE_SIGN_IN_ORIGIN) {
    super();
  }

  public override async start(
    options: StartSignInOptions,
  ): Promise<PendingSignIn> {
    const { server, returnUrl, state } = options;
    const { connection } = server;
    const request = fetchFor(connection.url);
    try {
      const service = await this.discover(options, request);
      const { metadata, resource, scope } = service;
      const client =
        appOf(connection) ?? (await register(service, returnUrl, request));
      const { authorizationUrl, codeVerifier } = await startAuthorization(
        metadata.issuer,
        {
          metadata,
          clientInformation: client,
          redirectUrl: returnUrl,
          scope,
          state,
          resource: resource ?? undefined,
        },
      );
      if (authorizationUrl.origin === this.googleOrigin)
        askGoogleForRenewal(authorizationUrl);
      return {
        url: authorizationUrl.href,
        finish: (code, issuer) =>
          this.explain(async () =>
            toSignIn(
              client,
              service,
              await exchangeAuthorization(metadata.issuer, {
                metadata,
                clientInformation: client,
                authorizationCode: code,
                iss: issuer ?? undefined,
                codeVerifier,
                redirectUri: returnUrl,
                resource: resource ?? undefined,
                fetchFn: request,
              }),
              connection.url,
            ),
          ),
      };
    } catch (error) {
      if (error instanceof McpException) throw error;
      this.logger.warn(`Could not start a sign-in: ${nameOf(error)}`);
      throw new McpException(ChatsErrorCode.McpSignInUnsupported, {
        cause: error,
      });
    }
  }

  public override async renew(signIn: McpSignIn): Promise<McpSignIn> {
    const { client, service, resource, refreshToken } = signIn;
    if (!refreshToken) throw new SignInEnded();
    try {
      const tokens = await refreshAuthorization(service.issuer, {
        metadata: toMetadata(service),
        clientInformation: client,
        refreshToken,
        resource: resource ?? undefined,
        fetchFn: request,
      });
      return { ...signIn, ...toTokens(tokens) };
    } catch (error) {
      // Непонятный ответ мог прийти и не от самого сервиса.
      const isRefused =
        error instanceof OAuthError &&
        error.code !== OAuthErrorCode.ServerError &&
        error.code !== OAuthErrorCode.TemporarilyUnavailable;
      if (isRefused) throw new SignInEnded(error.code);
      throw new Error(`the service did not renew it: ${nameOf(error)}`, {
        cause: error,
      });
    }
  }

  public override async revoke({
    client,
    service,
    accessToken,
    refreshToken,
  }: McpSignIn): Promise<void> {
    if (!service.revocationEndpoint) return;
    const { client_id: id, client_secret: secret = '' } = client;
    const isBasic =
      selectClientAuthMethod(client, service.authMethods) ===
      'client_secret_basic';
    try {
      const response = await request(service.revocationEndpoint, {
        method: 'POST',
        headers: isBasic
          ? { Authorization: `Basic ${btoa(`${id}:${secret}`)}` }
          : {},
        body: new URLSearchParams({
          token: refreshToken ?? accessToken,
          ...(!isBasic && { client_id: id }),
          ...(!isBasic && secret && { client_secret: secret }),
        }),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      this.logger.warn(
        `The service did not revoke a sign-in: ${nameOf(error)}`,
      );
    }
  }

  private async discover(
    { server, challenge }: StartSignInOptions,
    request: typeof fetch,
  ): Promise<Service> {
    const { url } = server.connection;
    const { authorizationServerMetadata: metadata, resourceMetadata } =
      await discoverOAuthServerInfo(url, {
        resourceMetadataUrl: challenge.metadataUrl
          ? new URL(challenge.metadataUrl)
          : undefined,
        fetchFn: request,
      });
    if (!metadata) throw new Error('no metadata of the service');
    // Без PKCE перехваченный код подошёл бы кому угодно.
    if (!metadata.code_challenge_methods_supported?.includes('S256'))
      throw new Error('the service has no PKCE');
    if (!isSafe(metadata.authorization_endpoint, url))
      throw new Error('the sign-in page is not safe');

    const resource = resourceMetadata?.resource ?? null;
    const isOfAnother =
      resource &&
      !checkResourceAllowed({
        requestedResource: resourceUrlFromServerUrl(url),
        configuredResource: resource,
      });
    if (isOfAnother) throw new Error('the metadata is of another server');

    const scopes =
      challenge.scope?.split(' ') ?? resourceMetadata?.scopes_supported ?? [];
    if (scopes.length && metadata.scopes_supported?.includes(OFFLINE_ACCESS))
      scopes.push(OFFLINE_ACCESS);
    const scope = [...new Set(scopes)].join(' ') || undefined;
    return { metadata, resource, scope };
  }

  private async explain<Result>(
    action: () => Promise<Result>,
  ): Promise<Result> {
    try {
      return await action();
    } catch (error) {
      if (error instanceof McpException) throw error;
      this.logger.warn(`Could not finish a sign-in: ${nameOf(error)}`);
      const isRefused =
        error instanceof OAuthError || error instanceof IssuerMismatchError;
      throw new McpException(
        isRefused
          ? ChatsErrorCode.McpSignInRefused
          : ChatsErrorCode.McpSignInUnsupported,
        { cause: error },
      );
    }
  }
}

/** Не тексты: в них бывают ответы сервиса с ключами. */
const nameOf = (error: unknown): string => {
  if (error instanceof OAuthError) return error.code;
  if (error instanceof McpException) return error.message;
  if (error instanceof RegistrationRejectedError)
    return `registration was refused with HTTP ${error.status}`;
  if (error instanceof InsecureTokenEndpointError)
    return 'the token endpoint is not HTTPS';
  return error instanceof Error && error.constructor === Error
    ? error.message
    : String((error as Error).name);
};

const isLoopback = ({ hostname }: URL): boolean =>
  ['localhost', '127.0.0.1', '[::1]'].includes(hostname);

/**
 * Адреса сервиса называет сам сервер. Без HTTPS можно только к нему же, а если
 * он на этой машине, то и к соседу.
 */
const isSafe = (address: string, serverUrl: string): boolean => {
  const url = new URL(address);
  const server = new URL(serverUrl);
  if (url.protocol === 'https:') return true;
  return (
    url.protocol === 'http:' &&
    (url.origin === server.origin || (isLoopback(url) && isLoopback(server)))
  );
};

const request: typeof fetch = async (url, init) => {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, { ...init, redirect: 'error', signal });
  } catch (error) {
    throw new McpException(ChatsErrorCode.McpSignInUnavailable, {
      cause: error,
    });
  }
  if (response.status < 500 && response.status !== TOO_MANY_REQUESTS)
    return response;
  await response.body?.cancel();
  throw new McpException(ChatsErrorCode.McpSignInUnavailable);
};

const fetchFor =
  (serverUrl: string): typeof fetch =>
  (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!isSafe(url, serverUrl))
      throw new Error('the service has an address without HTTPS');
    return request(input, init);
  };

/**
 * `offline_access` у Google нет, вместо него параметр. А без `prompt` токен для
 * продления он даёт только при первом входе, и повторный прожил бы час.
 */
const askGoogleForRenewal = ({ searchParams }: URL): void => {
  searchParams.set('access_type', 'offline');
  searchParams.set('prompt', 'consent');
};

const appOf = ({ app }: McpUrlConnection): Client | null =>
  app && {
    client_id: app.clientId,
    ...(app.clientSecret && { client_secret: app.clientSecret }),
  };

const register = async (
  { metadata, scope }: Service,
  returnUrl: string,
  request: typeof fetch,
): Promise<Client> => {
  if (!metadata.registration_endpoint)
    throw new McpException(ChatsErrorCode.McpAppNeeded);

  const isLoopbackReturn = returnUrl === MCP_LOOPBACK_RETURN_URL;
  const methods = metadata.token_endpoint_auth_methods_supported ?? ['none'];
  try {
    const client = await registerClient(metadata.issuer, {
      metadata,
      clientMetadata: {
        client_name: 'Murr',
        redirect_uris: [returnUrl],
        grant_types: GRANT_TYPES,
        response_types: ['code'],
        token_endpoint_auth_method:
          ['none', 'client_secret_post'].find((one) => methods.includes(one)) ??
          'client_secret_basic',
        application_type: isLoopbackReturn ? 'native' : 'web',
      },
      scope,
      fetchFn: request,
    });
    const { client_id, client_secret, token_endpoint_auth_method } = client;
    return { client_id, client_secret, token_endpoint_auth_method };
  } catch (error) {
    if (!(error instanceof RegistrationRejectedError)) throw error;
    // Не зарегистрировать сервис может и вовсе никого, но это скажет только он.
    const canReturnElsewhere = error.status === 400 && !isLoopbackReturn;
    throw new McpException(
      canReturnElsewhere
        ? ChatsErrorCode.McpReturnRefused
        : ChatsErrorCode.McpAppNeeded,
      { cause: error },
    );
  }
};

const toSignIn = (
  client: Client,
  { metadata, resource }: Service,
  tokens: OAuthTokens,
  serverUrl: string,
): McpSignIn => ({
  client,
  service: {
    issuer: metadata.issuer,
    tokenEndpoint: metadata.token_endpoint,
    revocationEndpoint: revocationEndpointOf(metadata, serverUrl),
    authMethods: metadata.token_endpoint_auth_methods_supported ?? [],
  },
  resource,
  ...toTokens(tokens),
});

const revocationEndpointOf = (
  metadata: AuthorizationServerMetadata,
  serverUrl: string,
): string | null => {
  if (!('revocation_endpoint' in metadata)) return null;
  const { revocation_endpoint: endpoint } = metadata;
  return endpoint && isSafe(endpoint, serverUrl) ? endpoint : null;
};

const toTokens = ({ access_token, refresh_token, expires_in }: OAuthTokens) => {
  const lifetimeMs = expires_in ? expires_in * 1000 : null;
  return {
    accessToken: access_token,
    refreshToken: refresh_token ?? null,
    renewAt:
      lifetimeMs &&
      Date.now() + lifetimeMs - Math.min(EARLY_RENEWAL_MAX_MS, lifetimeMs / 10),
  };
};

const toMetadata = ({
  issuer,
  tokenEndpoint,
  authMethods,
}: McpSignIn['service']): AuthorizationServerMetadata => ({
  issuer,
  token_endpoint: tokenEndpoint,
  token_endpoint_auth_methods_supported: authMethods,
  // Для продления не нужны, но в описании сервиса обязательны.
  authorization_endpoint: issuer,
  response_types_supported: [],
});
