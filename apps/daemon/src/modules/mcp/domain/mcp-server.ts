import { isDeepStrictEqual } from 'node:util';

import { z } from 'zod';

import {
  ChatsErrorCode,
  McpConnectionType,
  mcpServerNameSchema,
  McpSignInStatus,
  type McpConnectionDto,
  type McpSecretDto,
  type McpServerDto,
  type NewMcpConnectionDto,
  type SaveMcpServerDto,
} from '@murr/contracts/daemon/chats';

import { McpException } from './mcp.exception.js';

const secretsSchema = z.array(
  z.object({ name: z.string(), value: z.string() }),
);

const signInSchema = z.object({
  client: z.object({
    client_id: z.string(),
    client_secret: z.string().optional(),
    token_endpoint_auth_method: z.string().optional(),
  }),
  service: z.object({
    issuer: z.string(),
    tokenEndpoint: z.string(),
    revocationEndpoint: z.string().nullable(),
    authMethods: z.array(z.string()),
  }),
  /** Для какого сервера выдан токен, если сервер это называет. */
  resource: z.string().nullable(),
  accessToken: z.string(),
  refreshToken: z.string().nullable(),
  /** Немного раньше, чем токен перестанет действовать. */
  renewAt: z.number().nullable(),
});

const commandConnectionSchema = z.object({
  type: z.literal(McpConnectionType.Command),
  command: z.string(),
  args: z.array(z.string()),
  env: secretsSchema,
});

const urlConnectionSchema = z.object({
  type: z.literal(McpConnectionType.Url),
  url: z.string(),
  query: secretsSchema,
  headers: secretsSchema,
  app: z.object({ clientId: z.string(), clientSecret: z.string() }).nullable(),
  /** Сервер просил войти. */
  asksToSignIn: z.boolean(),
  signIn: signInSchema.nullable(),
});

/** MCP-сервер вместе с ключами. За пределы машины уходит только `toDto`. */
export const storedMcpServerSchema = z.object({
  id: z.uuid(),
  name: mcpServerNameSchema,
  agentIds: z.array(z.uuid()),
  connection: z.discriminatedUnion('type', [
    commandConnectionSchema,
    urlConnectionSchema,
  ]),
});

export type McpServer = z.infer<typeof storedMcpServerSchema>;
export type McpSecret = z.infer<typeof secretsSchema>[number];
export type McpSignIn = z.infer<typeof signInSchema>;
export type McpCommandConnection = z.infer<typeof commandConnectionSchema>;
export type McpUrlConnection = z.infer<typeof urlConnectionSchema>;
export type McpUrlServer = McpServer & { connection: McpUrlConnection };
export type McpCommandServer = McpServer & { connection: McpCommandConnection };

export const isUrlServer = (server: McpServer): server is McpUrlServer =>
  server.connection.type === McpConnectionType.Url;

export const isCommandServer = (
  server: McpServer,
): server is McpCommandServer =>
  server.connection.type === McpConnectionType.Command;

export const signInStatusOf = ({
  signIn,
  asksToSignIn,
}: McpUrlConnection): McpSignInStatus => {
  if (signIn) return McpSignInStatus.SignedIn;
  return asksToSignIn ? McpSignInStatus.Needed : McpSignInStatus.NotNeeded;
};

/** Ключ от владельца сервер не принял, если только он сам не просит войти. */
export const hasOwnKey = ({ headers, query }: McpUrlConnection): boolean =>
  headers.length > 0 || query.length > 0;

/** Сервер таким, каким его задал пользователь. `previous` хранит прежние ключи. */
export const toStored = (
  { serverId, name, agentIds, connection }: SaveMcpServerDto,
  previous: McpServer | null,
): McpServer => ({
  id: serverId,
  name,
  agentIds: [...new Set(agentIds)],
  connection: fillSecrets(connection, previous?.connection ?? null),
});

const fillSecrets = (
  next: NewMcpConnectionDto,
  previous: McpServer['connection'] | null,
): McpServer['connection'] => {
  if (next.type === McpConnectionType.Command) {
    const known = previous?.type === next.type ? previous.env : [];
    return { ...next, env: fill(next.env, known) };
  }

  // Ключи от одного адреса нельзя отправить на другой.
  const known =
    previous?.type === next.type && previous.url === next.url ? previous : null;
  const app = next.app && {
    clientId: next.app.clientId,
    clientSecret: next.app.clientSecret ?? secretOfApp(next.app, known),
  };
  // Вход выдан приложению, и с другим он не продлится.
  const keepsSignIn = known && isDeepStrictEqual(known.app, app);
  return {
    ...next,
    app,
    query: fill(next.query, known?.query ?? []),
    headers: fill(next.headers, known?.headers ?? []),
    asksToSignIn: !!app || (known?.asksToSignIn ?? false),
    signIn: keepsSignIn ? known.signIn : null,
  };
};

const secretOfApp = (
  { clientId }: { clientId: string },
  known: McpUrlConnection | null,
): string => {
  if (known?.app?.clientId !== clientId)
    throw new McpException(ChatsErrorCode.McpSecretNeeded);
  return known.app.clientSecret;
};

const fill = (
  secrets: readonly McpSecretDto[],
  known: readonly McpSecret[],
): McpSecret[] =>
  secrets.map(({ name, value }) => {
    const filled = value ?? known.find((one) => one.name === name)?.value;
    if (filled === undefined)
      throw new McpException(ChatsErrorCode.McpSecretNeeded);
    return { name, value: filled };
  });

export const toDto = ({
  id,
  name,
  agentIds,
  connection,
}: McpServer): McpServerDto => ({
  id,
  name,
  agentIds,
  connection: toConnectionDto(connection),
});

const toConnectionDto = (
  connection: McpServer['connection'],
): McpConnectionDto => {
  if (connection.type === McpConnectionType.Command) {
    const { type, command, args, env } = connection;
    return { type, command, args, env: namesOf(env) };
  }
  const { type, url, query, headers, app } = connection;
  return {
    type,
    url,
    query: namesOf(query),
    headers: namesOf(headers),
    app: app && { clientId: app.clientId, hasSecret: app.clientSecret !== '' },
    signIn: signInStatusOf(connection),
  };
};

const namesOf = (secrets: readonly McpSecret[]): string[] =>
  secrets.map(({ name }) => name);

/** Всё, чего не должно быть в тексте, который увидит пользователь. */
export const secretsOf = ({ connection }: McpServer): string[] => {
  if (connection.type === McpConnectionType.Command)
    return valuesOf(connection.env);
  const { query, headers, app, signIn } = connection;
  return [
    ...valuesOf([...query, ...headers]),
    app?.clientSecret,
    signIn?.accessToken,
    signIn?.refreshToken,
    signIn?.client.client_secret,
  ].filter((secret) => !!secret) as string[];
};

const valuesOf = (secrets: readonly McpSecret[]): string[] =>
  secrets.map(({ value }) => value);
