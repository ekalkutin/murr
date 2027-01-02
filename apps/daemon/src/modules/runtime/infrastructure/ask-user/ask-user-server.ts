import {
  McpServer,
  type ElicitRequestFormParams,
} from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';

import { MURR_VERSION } from '../../../../shared/murr-version.js';
import { ownAnswerKey } from '../acp/elicitation-form.js';

import { ASK_USER_SERVER, ASK_USER_TOOL } from './ask-user.js';

/** Таймер Node не умеет ждать дольше. */
const ANSWER_TIMEOUT_MS = 2 ** 31 - 1;

const inputSchema = z.object({
  questions: z
    .array(
      z.object({
        header: z.string().max(40).optional(),
        question: z.string().min(1),
        options: z
          .array(
            z.object({
              label: z.string().min(1),
              description: z.string().optional(),
            }),
          )
          .max(8)
          .optional(),
        multiSelect: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(3),
});
type Input = z.infer<typeof inputSchema>;
type Question = Input['questions'][number];
type Properties = ElicitRequestFormParams['requestedSchema']['properties'];

const questionKey = (index: number): string => `question_${index}`;

/**
 * Codex в обычном режиме вопросов не задаёт, поэтому получает свой инструмент.
 * Сам инструмент ничего не показывает: он просит Codex задать вопросы, и дальше
 * они идут тем же путём, что и вопросы Claude.
 */
export const createAskUserServer = (): McpServer => {
  const server = new McpServer({
    name: ASK_USER_SERVER,
    version: MURR_VERSION,
  });

  server.registerTool(
    ASK_USER_TOOL,
    {
      description:
        'Ask the user 1–3 short questions and wait for the answers. Use it instead of asking in a reply. Offer options when you can, the user may always answer in their own words.',
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ questions }, { mcpReq }) => {
      const { action, content } = await mcpReq.elicitInput(toForm(questions), {
        timeout: ANSWER_TIMEOUT_MS,
        signal: mcpReq.signal,
      });
      const text =
        action === 'accept'
          ? JSON.stringify(readAnswers(questions, content ?? {}))
          : 'The user did not answer. Go on without the answers or finish.';
      return { content: [{ type: 'text', text }] };
    },
  );

  return server;
};

/** Работает, пока Codex не закроет stdin. */
export const serveAskUserTool = async (): Promise<void> => {
  const server = createAskUserServer();
  const closed = Promise.withResolvers<void>();
  server.server.onclose = () => closed.resolve();
  await server.connect(new StdioServerTransport());
  await closed.promise;
};

const toForm = (questions: Question[]): ElicitRequestFormParams => ({
  mode: 'form',
  message:
    questions.length === 1
      ? questions[0]!.question
      : 'Please answer the following questions.',
  requestedSchema: {
    type: 'object',
    properties: Object.assign({}, ...questions.map(toProperties)) as Properties,
  },
});

const toProperties = (
  { header, question, options = [], multiSelect }: Question,
  index: number,
): Properties => {
  const key = questionKey(index);
  const common = { title: header, description: question };
  if (!options.length) return { [key]: { type: 'string', ...common } };

  const titled = options.map(({ label, description }) => ({
    const: label,
    title: label,
    description,
  }));
  return {
    [key]: multiSelect
      ? { type: 'array', ...common, items: { anyOf: titled } }
      : { type: 'string', ...common, oneOf: titled },
    [ownAnswerKey(key)]: { type: 'string' },
  };
};

const readAnswers = (questions: Question[], content: Record<string, unknown>) =>
  questions.map(({ question }, index) => {
    const key = questionKey(index);
    const answers = [content[key], content[ownAnswerKey(key)]]
      .flat()
      .filter((answer) => answer !== undefined);
    return { question, answer: answers.length ? answers : null };
  });
