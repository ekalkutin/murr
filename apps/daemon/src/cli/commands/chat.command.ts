import { createInterface } from 'node:readline';

import { Command, CommandRunner, Option } from 'nest-commander';

import type {
  QuestionAnswerDto,
  QuestionDto,
} from '@murr/contracts/daemon/chats';
import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind } from '@murr/contracts/server/machines';

import {
  OpenRuntimeSessionUseCase,
  RuntimeSessionEventType,
  type Approval,
  type RuntimeSession,
  type RuntimeSessionEvent,
} from '../../modules/runtime/index.js';

type ChatOptions = Readonly<{
  resume?: string;
  instructions?: string;
}>;

type QuestionForm = {
  id: string;
  questions: QuestionDto[];
  answers: QuestionAnswerDto[];
};

const RUNTIME_KINDS = Object.values(RuntimeKind);

/** Для разработки: сессия runtime без сервера и Web. */
@Command({
  name: 'chat',
  description: 'talk to a runtime in the current directory',
  arguments: '<runtime>',
  argsDescription: { runtime: RUNTIME_KINDS.join(' or ') },
  options: { hidden: true },
})
export class ChatCommand extends CommandRunner {
  constructor(private readonly openRuntimeSession: OpenRuntimeSessionUseCase) {
    super();
  }

  public override async run(
    [runtime]: string[],
    options: ChatOptions,
  ): Promise<void> {
    const kind = RUNTIME_KINDS.find((item) => item === runtime);
    if (!kind)
      this.command.error(`The runtime is ${RUNTIME_KINDS.join(' or ')}.`);

    const session = await this.openRuntimeSession.execute(kind, {
      folder: process.cwd(),
      permissionMode: PermissionMode.Ask,
      instructions: options.instructions,
      sessionId: options.resume,
    });
    process.stdout.write(
      `Session ${session.id}. Ctrl+C stops the agent, Ctrl+D exits.\n`,
    );

    try {
      await this.talk(session);
    } finally {
      await session.close();
    }
  }

  @Option({
    flags: '--resume <session>',
    description: 'continue a previous session',
  })
  public parseResume(value: string): string {
    return value;
  }

  @Option({
    flags: '--instructions <text>',
    description: 'instructions of the agent',
  })
  public parseInstructions(value: string): string {
    return value;
  }

  private async talk(session: RuntimeSession): Promise<void> {
    const terminal = createInterface(process.stdin, process.stdout);
    const approvals: Approval[] = [];
    const forms: QuestionForm[] = [];

    const handleLine = async (line: string): Promise<void> => {
      const [approval] = approvals;
      if (approval) {
        const option = approval.options[Number(line) - 1];
        if (option) session.answerApproval(approval.id, option.id);
      } else if (forms[0]) answerNext(session, forms[0], line);
      else if (line.trim()) await session.send(line);
    };

    try {
      await new Promise<void>((resolve, reject) => {
        session.events.subscribe({
          next: (event) => {
            trackApprovals(approvals, event);
            trackForms(forms, event);
            process.stdout.write(format(event));
          },
          error: reject,
        });
        terminal.on('line', (line) => void handleLine(line).catch(reject));
        terminal.on('SIGINT', () => void session.stop().catch(reject));
        terminal.on('close', resolve);
      });
    } finally {
      terminal.close();
    }
  }
}

const trackApprovals = (
  approvals: Approval[],
  event: RuntimeSessionEvent,
): void => {
  if (event.type === RuntimeSessionEventType.ApprovalRequested)
    approvals.push(event.approval);
  if (event.type === RuntimeSessionEventType.ApprovalClosed)
    approvals.splice(
      approvals.findIndex(({ id }) => id === event.approvalId),
      1,
    );
};

const trackForms = (
  forms: QuestionForm[],
  event: RuntimeSessionEvent,
): void => {
  if (event.type === RuntimeSessionEventType.QuestionsAsked)
    forms.push({ id: event.formId, questions: event.questions, answers: [] });
  if (event.type === RuntimeSessionEventType.QuestionsClosed)
    forms.splice(
      forms.findIndex(({ id }) => id === event.formId),
      1,
    );
};

/** Каждая строка отвечает на следующий вопрос номером варианта или своими словами. */
const answerNext = (
  session: RuntimeSession,
  { id, questions, answers }: QuestionForm,
  line: string,
): void => {
  const question = questions[answers.length];
  if (!question || !line.trim()) return;

  const option = question.options[Number(line) - 1];
  answers.push({
    questionId: question.id,
    selected: option ? [option.label] : [],
    text: option ? null : line,
  });
  if (answers.length === questions.length) session.answerQuestions(id, answers);
};

const format = (event: RuntimeSessionEvent): string => {
  switch (event.type) {
    case RuntimeSessionEventType.MessageChunk:
      return event.text;
    case RuntimeSessionEventType.Action:
      return `\n[${event.action.status}] ${event.action.title}\n`;
    case RuntimeSessionEventType.ApprovalRequested: {
      const { title, description, options } = event.approval;
      const choices = options.map(({ name }, index) => `${index + 1}. ${name}`);
      return `\n${[title, description, ...choices].filter(Boolean).join('\n')}\n`;
    }
    case RuntimeSessionEventType.QuestionsAsked:
      return event.questions
        .map(({ text, options }) =>
          [
            `\n${text}`,
            ...options.map(({ label }, index) => `${index + 1}. ${label}`),
            '',
          ].join('\n'),
        )
        .join('');
    case RuntimeSessionEventType.RunFinished:
      return `\n[${[event.result, event.reason].filter(Boolean).join(': ')}]\n`;
    default:
      return '';
  }
};
