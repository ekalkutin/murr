import { describe, expect, it } from 'vitest';

import {
  chatCommandSchema,
  chatEventSchema,
  ChatItemKind,
  ChatsLimits,
  createMcpSignInState,
  machineIdOfMcpReturn,
  mcpReturnSchema,
  mcpServerSchema,
  memoryFileSchema,
  MemoryLimits,
  memorySizeOf,
  protocolVersionSchema,
  saveMcpServerSchema,
  skillFilePathSchema,
  skillNameSchema,
  skillSourceSchema,
} from './index.ts';

const id = '0b0e7c5e-93a5-4f0e-9a55-3f0d1c0f7a11';
const date = '2027-01-02T03:04:05.000Z';
const message = { id, text: 'Fix the build' };
const run = {
  id,
  chatId: id,
  position: 0,
  status: 'running',
  startedAt: date,
  endedAt: null,
};
const chat = {
  id,
  agentId: id,
  title: 'Fix the build',
  latestRun: run,
  unknownMessageId: null,
  readPosition: 0,
  latestAgentMessagePosition: 2,
  needsAnswer: false,
  needsAnswerPosition: null,
  createdAt: date,
  updatedAt: date,
};
const item = { id, chatId: id, runId: id, position: 1, createdAt: date };
const accountMessage = {
  ...item,
  kind: 'message',
  author: 'account',
  text: 'Fix the build',
  delivery: 'pending',
};
const agentMessage = {
  ...item,
  kind: 'message',
  author: 'agent',
  text: 'Look',
  status: 'streaming',
};
const action = { ...item, kind: 'action', status: 'running', title: 'ls' };
const approval = {
  ...item,
  kind: 'approval',
  status: 'pending',
  title: 'rm',
  description: null,
  options: [{ id: 'yes', kind: 'approve', name: 'Yes' }],
};

const answers = [{ questionId: 'scope', selected: ['All'], text: null }];
const questionForm = {
  ...item,
  kind: 'question-form',
  status: 'pending',
  questions: [
    {
      id: 'scope',
      header: 'Scope',
      text: 'What should I check?',
      options: [
        { label: 'All', description: null },
        { label: 'Daemon', description: 'Only the daemon' },
      ],
      multiSelect: false,
      allowsOwnAnswer: true,
    },
  ],
};

const parseItem = (changed: object) =>
  chatEventSchema.safeParse({
    event: 'item-changed',
    data: { seq: 1, item: changed },
  });
const parseText = (text: string) =>
  chatCommandSchema.safeParse({
    id,
    command: 'send-message',
    data: { chatId: id, message: { id, text } },
  });

describe('commands', () => {
  it.each([
    ['subscribe', { protocolVersion: 1, cursor: { storeId: id, seq: 0 } }],
    ['load-items', { chatId: id, beforePosition: null }],
    ['create-chat', { chatId: id, agentId: id, message }],
    ['send-message', { chatId: id, message }],
    ['resend-message', { messageId: id, runId: id, delivery: 'undelivered' }],
    ['resend-message', { messageId: id, runId: id, delivery: 'unknown' }],
    ['stop-run', { runId: id }],
    ['continue-run', { runId: id }],
    ['answer-approval', { approvalId: id, optionId: 'yes' }],
    ['answer-questions', { formId: id, answers }],
    ['answer-questions', { formId: id, answers: null }],
    ['mark-read', { chatId: id, position: 2 }],
    ['list-memory', { agentId: id }],
    ['load-memory', { agentId: id, file: 'MEMORY.md' }],
    [
      'save-memory',
      { agentId: id, file: 'build-notes.md', text: '', baseHash: null },
    ],
  ])('accepts %s', (command, data) => {
    expect(chatCommandSchema.parse({ id, command, data })).toEqual({
      id,
      command,
      data,
    });
  });

  it('rejects an unknown command', () => {
    const command = { id, command: 'rename-chat', data: {} };

    expect(chatCommandSchema.safeParse(command).success).toBe(false);
  });

  it.each(['pending', 'delivered'])(
    'does not send a %s message again',
    (delivery) => {
      const command = {
        id,
        command: 'resend-message',
        data: { messageId: id, runId: id, delivery },
      };

      expect(chatCommandSchema.safeParse(command).success).toBe(false);
    },
  );

  it('keeps the text of a message as it was written', () => {
    const text = '    indented\n';

    expect(parseText(text).data).toMatchObject({ data: { message: { text } } });
  });

  it.each(['', ' \n\t', 'a'.repeat(ChatsLimits.messageMaxLength + 1)])(
    'rejects an empty, blank or too long message',
    (text) => expect(parseText(text).success).toBe(false),
  );

  it.each([
    ['no answers', []],
    ['an empty answer', [{ questionId: 'a', selected: [], text: null }]],
    ['a blank text', [{ questionId: 'a', selected: [], text: ' ' }]],
    ['two answers to one question', [...answers, ...answers]],
  ])('rejects %s', (_, invalid) => {
    const command = {
      id,
      command: 'answer-questions',
      data: { formId: id, answers: invalid },
    };

    expect(chatCommandSchema.safeParse(command).success).toBe(false);
  });

  it.each(['archive-chat', 'restore-chat'])('accepts %s', (command) => {
    const archive = { id, command, data: { chatId: id } };

    expect(chatCommandSchema.parse(archive)).toEqual(archive);
  });

  it.each([
    'memory.md',
    'Notes.md',
    'notes.txt',
    '../notes.md',
    'a/b.md',
    '.notes.md',
    `${'a'.repeat(MemoryLimits.fileNameMaxLength)}.md`,
  ])('does not take %s for a file of the memory', (file) => {
    expect(memoryFileSchema.safeParse(file).success).toBe(false);
  });

  it('counts the size of the memory in bytes', () => {
    const text = 'a é я € 😺';
    expect(memorySizeOf(text)).toBe(16);
  });

  it('reads the version of a client with another subscription', () => {
    const subscribe = {
      id,
      command: 'subscribe',
      data: { protocolVersion: 2, since: 'yesterday' },
    };

    expect(chatCommandSchema.safeParse(subscribe).success).toBe(false);
    expect(protocolVersionSchema.parse(subscribe).data.protocolVersion).toBe(2);
  });
});

describe('events', () => {
  it.each([
    ['protocol-unsupported', { commandId: id, protocolVersion: 2 }],
    ['command-accepted', { commandId: id }],
    ['command-rejected', { commandId: id, code: 'INVALID_COMMAND' }],
    ['snapshot', { cursor: { storeId: id, seq: 0 }, chats: [chat] }],
    [
      'items-loaded',
      {
        commandId: id,
        items: [
          accountMessage,
          agentMessage,
          action,
          approval,
          questionForm,
          { ...item, kind: 'session-lost' },
          { ...questionForm, status: 'answered', answers },
        ],
        runs: [run],
        hasMore: false,
      },
    ],
    ['chat-changed', { seq: 1, chat }],
    ['chat-changed', { seq: 1, chat: { ...chat, archivedAt: date } }],
    ['chat-deleted', { seq: 1, chatId: id }],
    ['run-changed', { seq: 1, run }],
    ['item-changed', { seq: 1, item: action }],
    ['message-chunk', { chatId: id, messageId: id, offset: 4, text: 'ing' }],
    [
      'memory-listed',
      {
        commandId: id,
        files: [{ file: 'MEMORY.md', sizeBytes: 12, updatedAt: date }],
      },
    ],
    ['memory-loaded', { commandId: id, text: '', hash: null }],
    ['memory-saved', { commandId: id, hash: 'abc' }],
  ])('accepts %s', (event, data) => {
    expect(chatEventSchema.parse({ event, data })).toEqual({ event, data });
  });

  it('keeps a page that has an item of a new kind', () => {
    const plan = { ...item, kind: 'plan', steps: [] };
    const event = chatEventSchema.parse({
      event: 'items-loaded',
      data: {
        commandId: id,
        items: [action, plan],
        runs: [],
        hasMore: false,
      },
    });

    expect(event.data).toMatchObject({
      items: [action, { ...item, kind: ChatItemKind.Unknown }],
    });
  });

  it.each([
    ['a damaged item of a known kind', { ...action, title: undefined }],
    ['an item without a run', { ...action, runId: undefined }],
    [
      'an account message without a delivery',
      { ...accountMessage, delivery: undefined },
    ],
    [
      'an agent message without a status',
      { ...agentMessage, status: undefined },
    ],
    ['an answer without an option', { ...approval, status: 'approved' }],
    [
      'answered questions without answers',
      { ...questionForm, status: 'answered' },
    ],
    [
      'a question that cannot be answered',
      {
        ...questionForm,
        questions: [
          { ...questionForm.questions[0], options: [], allowsOwnAnswer: false },
        ],
      },
    ],
    [
      'two questions with one id',
      {
        ...questionForm,
        questions: [...questionForm.questions, ...questionForm.questions],
      },
    ],
  ])('rejects %s', (_, damaged) => {
    expect(parseItem(damaged).success).toBe(false);
  });

  it('accepts an answered approval with the selected option', () => {
    const answered = {
      ...approval,
      status: 'approved',
      selectedOptionId: 'yes',
    };

    expect(parseItem(answered).data).toMatchObject({
      data: { item: answered },
    });
  });

  it('requires a reason field only for a failed run', () => {
    const parseRun = (changed: object) =>
      chatEventSchema.safeParse({
        event: 'run-changed',
        data: { seq: 1, run: { ...run, ...changed } },
      }).success;

    expect(parseRun({ status: 'interrupted' })).toBe(true);
    expect(parseRun({ status: 'failed' })).toBe(false);
    expect(parseRun({ status: 'failed', failureReason: null })).toBe(true);
  });
});

describe('MCP servers', () => {
  const connection = {
    type: 'url',
    url: 'https://mcp.example.com/mcp',
    query: [],
    headers: [],
    app: null,
  };
  const isValid = (changed: object, name = 'shop') =>
    saveMcpServerSchema.safeParse({
      serverId: id,
      name,
      agentIds: [id],
      connection: { ...connection, ...changed },
    }).success;

  it.each([
    'http://localhost:3000',
    'http://192.168.1.5:8000/mcp',
    'https://[::1]/mcp',
  ])('takes the address %s', (url) => expect(isValid({ url })).toBe(true));

  it.each([
    'https://user:password@example.com/mcp',
    'https://example.com/mcp?key=1',
    'https://example.com/mcp#a',
    'file:///etc/passwd',
    'example.com',
  ])('refuses the address %s', (url) => expect(isValid({ url })).toBe(false));

  it.each(['Shop', 'my shop', 'a__b', '', '-a', 'a'.repeat(33)])(
    'refuses the name %j',
    (name) => expect(isValid({}, name)).toBe(false),
  );

  it('refuses headers that would become other headers, and repeated names', () => {
    const header = { name: 'X-Key', value: 'a' };
    expect(isValid({ headers: [header] })).toBe(true);
    expect(isValid({ headers: [{ ...header, value: 'a\r\nHost: b' }] })).toBe(
      false,
    );
    expect(isValid({ headers: [{ ...header, name: 'X: a' }] })).toBe(false);
    expect(isValid({ headers: [header, header] })).toBe(false);
  });

  it('never carries a value of a secret back', () => {
    const server = {
      id,
      name: 'shop',
      agentIds: [],
      connection: { type: 'command', command: 'npx', args: [], env: ['KEY'] },
    };
    expect(mcpServerSchema.safeParse(server).success).toBe(true);
    const env = [{ name: 'KEY', value: 'a' }];
    expect(
      mcpServerSchema.safeParse({
        ...server,
        connection: { ...server.connection, env },
      }).success,
    ).toBe(false);
  });

  it.each([
    ['https://murr.example.com', true],
    ['http://localhost:8080', true],
    ['http://192.168.1.5:8080', false],
    ['http://localhost.evil.com', false],
    ['https://murr.example.com/path', false],
  ])('returns to %s: %s', (origin, isAllowed) =>
    expect(mcpReturnSchema.safeParse({ to: 'web', origin }).success).toBe(
      isAllowed,
    ),
  );

  it('tells which machine waits for the answer', () => {
    const state = createMcpSignInState(id, 'secret');
    expect(machineIdOfMcpReturn(`?code=a&state=${state}&iss=b`)).toBe(id);
    expect(machineIdOfMcpReturn('?code=a&state=foreign')).toBe(null);
    expect(machineIdOfMcpReturn('?code=a')).toBe(null);
  });
});

describe('skills', () => {
  it.each(['SKILL.md', 'scripts/run me.py', 'docs/описание.md'])(
    'takes the file %s',
    (path) => expect(skillFilePathSchema.safeParse(path).success).toBe(true),
  );

  it.each([
    '',
    '/etc/passwd',
    '../SKILL.md',
    'a/../b',
    'a//b',
    './a',
    'a/',
    'a\\b',
    'C:/a',
    'a\nb',
    'a\u202Egpj.sh',
    'a./b',
    'a ',
  ])('refuses the file %j', (path) => {
    expect(skillFilePathSchema.safeParse(path).success).toBe(false);
  });

  it.each(['..', 'PDF', 'a/b', '-a', 'a--b', '.claude', 'a'.repeat(65)])(
    'refuses the name %s',
    (name) => expect(skillNameSchema.safeParse(name).success).toBe(false),
  );

  it('takes only a whole commit of a repository on GitHub', () => {
    const source = {
      owner: 'anthropics',
      repo: 'skills',
      commit: 'a'.repeat(40),
      path: '.claude/skills/pdf',
    };
    const isValid = (changed: object) =>
      skillSourceSchema.safeParse({ ...source, ...changed }).success;

    expect(isValid({})).toBe(true);
    expect(isValid({ path: '' })).toBe(true);
    for (const wrong of [
      { commit: 'main' },
      { commit: 'a'.repeat(7) },
      { owner: 'evil.com/x' },
      { repo: '..' },
      { repo: 'a/b' },
      { path: '../x' },
    ])
      expect(isValid(wrong)).toBe(false);
  });
});
