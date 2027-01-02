import {
  InMemoryTransport,
  type JSONRPCMessage,
} from '@modelcontextprotocol/server';
import { expect, it } from 'vitest';

import { createAgentToolsServer } from './agent-tools-server.js';

/** Codex вызывает инструмент и на вопросы отвечает `answer`. */
const askThrough = async (answer: object, questions: object[]) => {
  const [codex, transport] = InMemoryTransport.createLinkedPair();
  const send = (message: object) =>
    codex.send({ jsonrpc: '2.0', ...message } as JSONRPCMessage);
  const called = Promise.withResolvers<{ content: [{ text: string }] }>();
  let form: unknown;

  codex.onmessage = (message) => {
    if ('method' in message && message.method === 'elicitation/create') {
      form = message.params;
      void send({ id: 'id' in message && message.id, result: answer });
    } else if ('result' in message && message.id === 1) {
      void send({ method: 'notifications/initialized' });
      void send({
        id: 2,
        method: 'tools/call',
        params: { name: 'ask_user', arguments: { questions } },
      });
    } else if ('result' in message) called.resolve(message.result as never);
  };
  await createAgentToolsServer({ asksUser: true }).connect(transport);
  await codex.start();
  await send({
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: { elicitation: {} },
      clientInfo: { name: 'codex', version: '1' },
    },
  });

  const { content } = await called.promise;
  return { text: content[0].text, form };
};

const questions = [
  {
    header: 'Database',
    question: 'Which database?',
    options: [{ label: 'PostgreSQL' }, { label: 'SQLite' }],
  },
  { question: 'How should I call it?' },
];

it('asks with a form and returns the answers to the agent', async () => {
  const { form, text } = await askThrough(
    {
      action: 'accept',
      content: { question_0: 'SQLite', question_0_custom: 'in memory' },
    },
    questions,
  );

  expect(form).toMatchObject({
    requestedSchema: {
      properties: {
        question_0: { type: 'string', title: 'Database' },
        question_0_custom: { type: 'string' },
        question_1: { type: 'string', description: 'How should I call it?' },
      },
    },
  });
  expect(JSON.parse(text)).toEqual([
    { question: 'Which database?', answer: ['SQLite', 'in memory'] },
    { question: 'How should I call it?', answer: null },
  ]);
});

it('tells the agent that the user did not answer', async () => {
  const { text } = await askThrough({ action: 'decline' }, questions);

  expect(text).toContain('did not answer');
});
