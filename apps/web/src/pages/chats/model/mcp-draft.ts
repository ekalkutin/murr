import { z } from 'zod';

import {
  McpConnectionType,
  mcpServerNameSchema,
  newMcpConnectionSchema,
  type McpConnectionDto,
  type McpSecretDto,
  type McpServerDto,
  type NewMcpConnectionDto,
} from '@murr/contracts/daemon/chats';

import {
  isCommandLine,
  joinCommandLine,
  splitCommandLine,
} from '../lib/command-line';

export type McpSecretDraft = {
  name: string;
  value: string;
  /** The machine has a value and does not show it. */
  isSaved: boolean;
};

/** What the user types. */
export type McpDraft = {
  type: McpConnectionType;
  name: string;
  url: string;
  query: McpSecretDraft[];
  headers: McpSecretDraft[];
  commandLine: string;
  env: McpSecretDraft[];
};

export type McpSecretsField = 'query' | 'headers' | 'env';

/** Keys of the messages that the form shows. */
export type McpDraftProblem =
  | 'nameInvalid'
  | 'urlInvalid'
  | 'commandInvalid'
  | 'keyNameInvalid'
  | 'keyValueInvalid'
  | 'keyValueNeeded'
  | 'keyNamesRepeat';

const EMPTY: McpDraft = {
  type: McpConnectionType.Url,
  name: '',
  url: '',
  query: [],
  headers: [],
  commandLine: '',
  env: [],
};

const savedSecrets = (names: string[]): McpSecretDraft[] =>
  names.map((name) => ({ name, value: '', isSaved: true }));

export const draftOf = (server: McpServerDto | null): McpDraft => {
  if (!server) return EMPTY;
  const { name, connection } = server;
  if (connection.type === McpConnectionType.Command)
    return {
      ...EMPTY,
      type: connection.type,
      name,
      commandLine: joinCommandLine([connection.command, ...connection.args]),
      env: savedSecrets(connection.env),
    };
  return {
    ...EMPTY,
    type: connection.type,
    name,
    url: connection.url,
    query: savedSecrets(connection.query),
    headers: savedSecrets(connection.headers),
  };
};

/** Values after `?` may be keys, so they move to the fields that hide them. */
export const splitAddress = (
  address: string,
): { url: string; query: McpSecretDraft[] } => {
  const [withQuery = ''] = address.trim().split('#');
  const start = withQuery.indexOf('?');
  if (start < 0) return { url: withQuery, query: [] };
  const values = new Map(new URLSearchParams(withQuery.slice(start)));
  return {
    url: withQuery.slice(0, start),
    query: [...values].map(([name, value]) => ({
      name,
      value,
      isSaved: false,
    })),
  };
};

/** The machine forgets the keys and the sign-in of the former address. */
export const isAnotherAddress = (
  server: McpServerDto | null,
  url: string,
): boolean =>
  server?.connection.type === McpConnectionType.Url &&
  server.connection.url !== url.trim();

const keepsSecrets = (server: McpServerDto | null, draft: McpDraft): boolean =>
  draft.type === McpConnectionType.Command ||
  !isAnotherAddress(server, draft.url);

const secretsOf = (drafts: McpSecretDraft[], isKept: boolean): McpSecretDto[] =>
  drafts.map(({ name, value, isSaved }) => ({
    name: name.trim(),
    value: isSaved && isKept && !value ? null : value,
  }));

export const connectionOfDraft = (
  draft: McpDraft,
  server: McpServerDto | null,
): NewMcpConnectionDto => {
  const isKept = keepsSecrets(server, draft);
  if (draft.type === McpConnectionType.Command) {
    const [command = '', ...args] = splitCommandLine(draft.commandLine);
    return {
      type: draft.type,
      command,
      args,
      env: secretsOf(draft.env, isKept),
    };
  }
  const saved = server?.connection;
  const app = saved?.type === McpConnectionType.Url && isKept && saved.app;
  return {
    type: draft.type,
    url: draft.url.trim(),
    query: secretsOf(draft.query, isKept),
    headers: secretsOf(draft.headers, isKept),
    app: app ? { clientId: app.clientId, clientSecret: null } : null,
  };
};

/** The same connection, for a change of something else. */
export const keptConnection = (
  connection: McpConnectionDto,
): NewMcpConnectionDto => {
  const kept = (names: string[]) =>
    names.map((name) => ({ name, value: null }));
  if (connection.type === McpConnectionType.Command)
    return { ...connection, env: kept(connection.env) };
  const { type, url, query, headers, app } = connection;
  return {
    type,
    url,
    query: kept(query),
    headers: kept(headers),
    app: app && { clientId: app.clientId, clientSecret: null },
  };
};

const problemAt = (path: PropertyKey[]): McpDraftProblem => {
  const [field, , part] = path;
  if (field === 'url') return 'urlInvalid';
  if (field === 'command' || field === 'args') return 'commandInvalid';
  if (part === 'name') return 'keyNameInvalid';
  return part === 'value' ? 'keyValueInvalid' : 'keyNamesRepeat';
};

const fieldAt = (path: PropertyKey[]): PropertyKey[] =>
  path[0] === 'command' || path[0] === 'args' ? ['commandLine'] : path;

/** The rules are those of the contract, named for the fields of the form. */
export const mcpDraftSchema = (server: McpServerDto | null) =>
  z.custom<McpDraft>().superRefine((draft, context) => {
    const report = (path: PropertyKey[], message: McpDraftProblem) =>
      context.addIssue({ code: 'custom', path, message });

    if (!mcpServerNameSchema.safeParse(draft.name).success)
      report(['name'], 'nameInvalid');
    const isCommand = draft.type === McpConnectionType.Command;
    if (isCommand && !isCommandLine(draft.commandLine))
      report(['commandLine'], 'commandInvalid');

    const connection = connectionOfDraft(draft, server);
    const { error } = newMcpConnectionSchema.safeParse(connection);
    for (const { path } of error?.issues ?? [])
      report(fieldAt(path), problemAt(path));

    const fields: McpSecretsField[] = isCommand
      ? ['env']
      : ['query', 'headers'];
    for (const field of fields)
      draft[field].forEach(({ value, isSaved }, index) => {
        if (!value && !(isSaved && keepsSecrets(server, draft)))
          report([field, index, 'value'], 'keyValueNeeded');
      });
  });

const LOCAL_HOST = /^(?:localhost|127(?:\.\d+){3}|\[::1\])$/;

/** Keys go to such an address as they are, for anybody on the way to read. */
export const isUnencrypted = (url: string): boolean => {
  if (!URL.canParse(url)) return false;
  const { protocol, hostname } = new URL(url);
  return protocol === 'http:' && !LOCAL_HOST.test(hostname);
};
