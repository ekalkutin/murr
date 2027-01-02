import {
  ChatCommand,
  ChatEvent,
  type ChatCommandDto,
  type ChatEventDto,
  type ChatsErrorCode,
} from '@murr/contracts/daemon/chats';

import type { MachineConnection } from './chats-source';

const ANSWERS = {
  [ChatCommand.ListMemory]: ChatEvent.MemoryListed,
  [ChatCommand.LoadMemory]: ChatEvent.MemoryLoaded,
  [ChatCommand.SaveMemory]: ChatEvent.MemorySaved,
  [ChatCommand.ListSkills]: ChatEvent.SkillsListed,
  [ChatCommand.FindSkills]: ChatEvent.SkillsFound,
  [ChatCommand.PreviewSkill]: ChatEvent.SkillPreviewed,
  [ChatCommand.LoadSkillFile]: ChatEvent.SkillFileLoaded,
  [ChatCommand.InstallSkill]: ChatEvent.SkillInstalled,
  [ChatCommand.RemoveSkill]: ChatEvent.SkillRemoved,
  [ChatCommand.ListMcpServers]: ChatEvent.McpServersListed,
  [ChatCommand.SaveMcpServer]: ChatEvent.McpServerUpdated,
  [ChatCommand.RemoveMcpServer]: ChatEvent.McpServerRemoved,
  [ChatCommand.CheckMcpServer]: ChatEvent.McpServerChecked,
  [ChatCommand.StartMcpSignIn]: ChatEvent.McpSignInStarted,
  [ChatCommand.FinishMcpSignIn]: ChatEvent.McpServerUpdated,
  [ChatCommand.SignOutMcpServer]: ChatEvent.McpServerUpdated,
} as const;

export type AgentCommand = keyof typeof ANSWERS;
export type AgentCommandData<Command extends AgentCommand> = Extract<
  ChatCommandDto,
  { command: Command }
>['data'];
export type AgentAnswer<Command extends AgentCommand> = Extract<
  ChatEventDto,
  { event: (typeof ANSWERS)[Command] }
>['data'];
type AnswerEvent = Extract<
  ChatEventDto,
  { event: (typeof ANSWERS)[AgentCommand] }
>;

const ANSWER_EVENTS: ReadonlySet<ChatEvent> = new Set(Object.values(ANSWERS));

const isAnswer = (event: ChatEventDto): event is AnswerEvent =>
  ANSWER_EVENTS.has(event.event);

export class RequestRefusal extends Error {
  readonly code: ChatsErrorCode;

  constructor(code: ChatsErrorCode) {
    super(code);
    this.code = code;
  }
}

/** Anything else is a mistake in the page. */
export const refusalCode = (error: unknown): ChatsErrorCode => {
  if (error instanceof RequestRefusal) return error.code;
  throw error;
};

type Waiting = {
  resolve: (answer: AnswerEvent['data']) => void;
  reject: (refusal: RequestRefusal) => void;
};

/**
 * The memory, the skills and the MCP servers. Apart from the chats, whose state
 * and storage must not get them.
 */
export class AgentRequests {
  private readonly waiting = new Map<string, Waiting>();

  /** After a break the command goes out again, so the answer may take long. */
  public ask<Command extends AgentCommand>(
    connection: MachineConnection,
    command: Command,
    data: AgentCommandData<Command>,
    signal?: AbortSignal,
  ): Promise<AgentAnswer<Command>> {
    const id = crypto.randomUUID();
    signal?.addEventListener('abort', () => {
      if (this.waiting.delete(id)) connection.forget(id);
    });
    return new Promise<AnswerEvent['data']>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      connection.send({ id, command, data } as ChatCommandDto);
    }) as Promise<AgentAnswer<Command>>;
  }

  public receive(event: ChatEventDto): void {
    if (isAnswer(event)) this.take(event.data.commandId)?.resolve(event.data);
    if (event.event === ChatEvent.CommandRejected)
      this.take(event.data.commandId)?.reject(
        new RequestRefusal(event.data.code),
      );
  }

  private take(commandId: string): Waiting | undefined {
    const waiting = this.waiting.get(commandId);
    this.waiting.delete(commandId);
    return waiting;
  }
}
