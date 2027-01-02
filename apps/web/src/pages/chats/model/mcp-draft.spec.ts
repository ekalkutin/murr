import { describe, expect, it } from 'vitest';

import {
  McpConnectionType,
  McpSignInStatus,
  newMcpConnectionSchema,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';

import {
  connectionOfDraft,
  draftOf,
  isUnencrypted,
  keptConnection,
  mcpDraftSchema,
  splitAddress,
  type McpDraft,
} from './mcp-draft';

const SERVER: McpServerDto = {
  id: crypto.randomUUID(),
  name: 'shop',
  agentIds: [],
  connection: {
    type: McpConnectionType.Url,
    url: 'https://mcp.shop.com/mcp',
    query: ['key'],
    headers: ['Authorization'],
    app: { clientId: 'murr', hasSecret: true },
    signIn: McpSignInStatus.SignedIn,
  },
};

const problemsOf = (draft: McpDraft, server: McpServerDto | null = null) =>
  Object.fromEntries(
    (mcpDraftSchema(server).safeParse(draft).error?.issues ?? []).map(
      ({ path, message }) => [path.join('.'), message],
    ),
  );

describe('keys', () => {
  it('leaves those the machine has', () => {
    expect(connectionOfDraft(draftOf(SERVER), SERVER)).toEqual(
      keptConnection(SERVER.connection),
    );
    expect(problemsOf(draftOf(SERVER), SERVER)).toEqual({});
  });

  it('asks for them again for another address', () => {
    const draft = { ...draftOf(SERVER), url: 'https://other.com/mcp' };
    expect(problemsOf(draft, SERVER)).toEqual({
      'query.0.value': 'keyValueNeeded',
      'headers.0.value': 'keyValueNeeded',
    });
    expect(connectionOfDraft(draft, SERVER)).toMatchObject({ app: null });
  });

  it('moves what follows the address to the fields that hide it', () => {
    expect(splitAddress(' https://a.com/mcp?key=a%20b&v=1#top ')).toEqual({
      url: 'https://a.com/mcp',
      query: [
        { name: 'key', value: 'a b', isSaved: false },
        { name: 'v', value: '1', isSaved: false },
      ],
    });
  });
});

it('sends a command as a program and its arguments', () => {
  const draft: McpDraft = {
    ...draftOf(null),
    type: McpConnectionType.Command,
    name: 'files',
    commandLine: 'npx -y server "/my files"',
    env: [{ name: 'KEY', value: '1', isSaved: false }],
  };
  const connection = connectionOfDraft(draft, null);
  expect(newMcpConnectionSchema.parse(connection)).toEqual({
    type: McpConnectionType.Command,
    command: 'npx',
    args: ['-y', 'server', '/my files'],
    env: [{ name: 'KEY', value: '1' }],
  });
  expect(problemsOf(draft)).toEqual({});
});

it('names the field of every problem', () => {
  const twice = { name: 'Key', value: '1', isSaved: false };
  expect(
    problemsOf({
      ...draftOf(null),
      name: 'My Server',
      url: 'mcp.shop.com',
      headers: [twice, twice],
      query: [{ name: '', value: '1', isSaved: false }],
    }),
  ).toEqual({
    name: 'nameInvalid',
    url: 'urlInvalid',
    headers: 'keyNamesRepeat',
    'query.0.name': 'keyNameInvalid',
  });
  expect(
    problemsOf({
      ...draftOf(null),
      type: McpConnectionType.Command,
      name: 'a',
      commandLine: 'node "a',
    }),
  ).toEqual({ commandLine: 'commandInvalid' });
});

it.each([
  ['http://192.168.1.5/mcp', true],
  ['http://localhost:3000/mcp', false],
  ['http://127.0.0.1/mcp', false],
  ['https://a.com', false],
  ['http', false],
])('warns about %s: %s', (url, isWarned) =>
  expect(isUnencrypted(url)).toBe(isWarned),
);
