import { z } from 'zod';

export const McpLimits = {
  serversMaxCount: 50,
  nameMaxLength: 32,
  commandMaxLength: 4096,
  argsMaxCount: 100,
  urlMaxLength: 2048,
  secretsMaxCount: 50,
  secretNameMaxLength: 256,
  secretMaxLength: 16 * 1024,
  agentsMaxCount: 1000,
  /** Of the address a sign-in page returns to, or its query. */
  returnMaxLength: 8 * 1024,
} as const;

/** The page of Web that gets the answer of a sign-in page, see `finish-mcp-sign-in`. */
export const MCP_CALLBACK_PATH = '/mcp-callback';

/**
 * Where a sign-in returns without the page of Web. Only a browser on the machine
 * itself gets there, in any other the user copies this address with its query.
 */
export const MCP_LOOPBACK_RETURN_URL = 'http://127.0.0.1:28418/callback';

/** Agents see the server as `murr-<name>`, so it is never one of the user's own. */
export const mcpServerNameSchema = z
  .string()
  .max(McpLimits.nameMaxLength)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/** The address without the query: its values may be keys, see `query`. */
export const mcpUrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(McpLimits.urlMaxLength)
  // Without a login, a query and a fragment.
  .regex(/^[^?#]*$/)
  .regex(/^https?:\/\/[^/@\\]+(?:\/|$)/i);

const secretNameSchema = z
  .string()
  .min(1)
  .max(McpLimits.secretNameMaxLength)
  // eslint-disable-next-line no-control-regex
  .regex(/^[^\u0000-\u001f\u007f]+$/);
const environmentNameSchema = secretNameSchema.regex(/^[A-Za-z_]\w*$/);
const headerNameSchema = secretNameSchema.regex(/^[\w!#$%&'*+.^`|~-]+$/);

/**
 * The machine keeps the value and never sends it back. `null` leaves the one it
 * has, so the user does not have to type it again to change something else.
 */
const secretOf = (name: z.ZodType<string>, value: z.ZodType<string>) =>
  z.object({ name, value: value.nullable() });
const secretsOf = (name: z.ZodType<string>, value: z.ZodType<string>) =>
  z
    .array(secretOf(name, value))
    .max(McpLimits.secretsMaxCount)
    .refine(
      (secrets) =>
        new Set(secrets.map((secret) => secret.name)).size === secrets.length,
    );

const secretValueSchema = z
  .string()
  .max(McpLimits.secretMaxLength)
  .refine((value) => !value.includes('\0'));
const headerValueSchema = secretValueSchema.regex(/^[\t\x20-\x7e\x80-\xff]*$/);

export type McpSecretDto = Readonly<{ name: string; value: string | null }>;

export const McpConnectionType = {
  /** A program on the machine that the agent talks to. */
  Command: 'command',
  /** Streamable HTTP. The older SSE transport is not supported. */
  Url: 'url',
} as const;
export type McpConnectionType =
  (typeof McpConnectionType)[keyof typeof McpConnectionType];

/** What the user sets. */
export const newMcpConnectionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal(McpConnectionType.Command),
    /** A name such as `npx` or a full path. */
    command: z
      .string()
      .min(1)
      .max(McpLimits.commandMaxLength)
      .refine((command) => !command.includes('\0')),
    /** Shown back, so keys belong to `env`. */
    args: z
      .array(
        z
          .string()
          .max(McpLimits.commandMaxLength)
          .refine((argument) => !argument.includes('\0')),
      )
      .max(McpLimits.argsMaxCount),
    env: secretsOf(environmentNameSchema, secretValueSchema),
  }),
  z.object({
    type: z.literal(McpConnectionType.Url),
    url: mcpUrlSchema,
    query: secretsOf(secretNameSchema, secretValueSchema),
    headers: secretsOf(headerNameSchema, headerValueSchema),
    /**
     * The own app of the user, for services that register no others: GitHub,
     * Slack, Google. `clientSecret` is empty if the app has none, `null` leaves
     * the one the machine has.
     */
    app: z
      .object({
        clientId: z.string().min(1).max(McpLimits.secretMaxLength),
        clientSecret: secretValueSchema.nullable(),
      })
      .nullable(),
  }),
]);
export type NewMcpConnectionDto = z.infer<typeof newMcpConnectionSchema>;

export const McpSignInStatus = {
  /** The server has not asked for it. */
  NotNeeded: 'not-needed',
  /** Never signed in, signed out, or the service has ended the sign-in. */
  Needed: 'needed',
  SignedIn: 'signed-in',
} as const;
export type McpSignInStatus =
  (typeof McpSignInStatus)[keyof typeof McpSignInStatus];

const secretNamesSchema = z.array(z.string());

/** Of secrets there are only names. */
export const mcpConnectionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal(McpConnectionType.Command),
    command: z.string(),
    args: z.array(z.string()),
    env: secretNamesSchema,
  }),
  z.object({
    type: z.literal(McpConnectionType.Url),
    url: z.string(),
    query: secretNamesSchema,
    headers: secretNamesSchema,
    app: z.object({ clientId: z.string(), hasSecret: z.boolean() }).nullable(),
    signIn: z.enum(McpSignInStatus),
  }),
]);
export type McpConnectionDto = z.infer<typeof mcpConnectionSchema>;

export const mcpServerSchema = z.object({
  id: z.uuid(),
  name: mcpServerNameSchema,
  /** Who may use it. Agents of other machines and deleted ones may be here too. */
  agentIds: z.array(z.uuid()),
  connection: mcpConnectionSchema,
});
export type McpServerDto = z.infer<typeof mcpServerSchema>;

export const McpCheckResult = {
  Works: 'works',
  /** Offer to sign in. */
  SignInNeeded: 'sign-in-needed',
  /** The server does not accept the key from `headers` or `query`. */
  KeyRefused: 'key-refused',
  /** There is no such program on the machine. */
  CommandNotFound: 'command-not-found',
  /** The program has ended or the server has answered with an error. */
  Failed: 'failed',
  /** No connection, or no answer in time. */
  Unreachable: 'unreachable',
} as const;
export type McpCheckResult =
  (typeof McpCheckResult)[keyof typeof McpCheckResult];

export const mcpToolSchema = z.object({
  name: z.string(),
  description: z.string().nullable(),
});
export type McpToolDto = z.infer<typeof mcpToolSchema>;

/**
 * Where the browser comes back to. `web` is the address Murr is open at: it has to
 * be HTTPS or `localhost`. Some services accept only `loopback`, and say so on
 * their own page, which the machine cannot see: so the user has to choose it.
 */
export const mcpReturnSchema = z.discriminatedUnion('to', [
  z.object({
    to: z.literal('web'),
    origin: z
      .string()
      .max(McpLimits.urlMaxLength)
      .regex(/^(?:https:\/\/[a-z\d.-]+|http:\/\/localhost)(?::\d{1,5})?$/),
  }),
  z.object({ to: z.literal('loopback') }),
]);
export type McpReturnDto = z.infer<typeof mcpReturnSchema>;

const STATE_SEPARATOR = '.';

export const createMcpSignInState = (
  machineId: string,
  secret: string,
): string => `${machineId}${STATE_SEPARATOR}${secret}`;

/**
 * Which machine waits for this answer of a sign-in page, so any device can pass
 * it on. `query` is the query of the callback page or of a pasted address.
 */
export const machineIdOfMcpReturn = (query: string): string | null => {
  const state = /(?:^|[?&])state=([^&#]*)/.exec(query)?.[1];
  const machineId = state?.split(STATE_SEPARATOR)[0];
  return z.uuid().safeParse(machineId).data ?? null;
};
