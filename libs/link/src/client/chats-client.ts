import {
  ChatCommand,
  ChatEvent,
  chatEventSchema,
  CHATS_PROTOCOL_VERSION,
  type ChatCommandDto,
  type ChatEventDto,
  type ChatsCursorDto,
} from '@murr/contracts/daemon/chats';

import type { MessageStream } from '../message-stream.ts';

import { LinkProblem } from './link-failure.ts';
import { MachineLink, type LinkState } from './machine-link.ts';

type Handlers = Readonly<{
  onState: (state: LinkState) => void;
  /** Without answers to its own `subscribe`. */
  onEvent: (event: ChatEventDto) => void;
}>;

/**
 * Chats of one machine. Subscribes itself, after a break goes on from the last
 * change it has got and sends commands without an answer again. The machine runs
 * a command once, whatever number of times it comes.
 */
export class ChatsClient {
  private readonly link: MachineLink;
  private readonly handlers: Handlers;
  private stream: MessageStream | null = null;
  private cursor: ChatsCursorDto | null = null;
  private subscriptionId: string | null = null;
  private isSubscribed = false;
  private readonly unanswered = new Map<string, ChatCommandDto>();

  constructor(
    dial: (signal: AbortSignal) => Promise<MessageStream>,
    handlers: Handlers,
  ) {
    this.handlers = handlers;
    this.link = new MachineLink(dial, {
      onState: handlers.onState,
      onStream: (stream) => this.subscribe(stream),
      onMessage: (message) => this.receive(message),
    });
  }

  public start = (): void => this.link.start();
  public retry = (): void => this.link.retry();
  public check = (): void => this.link.check();
  public changeNetwork = (): void => this.link.changeNetwork();

  /** Commands without an answer stay and go out after the next `start()`. */
  public stop = (): void => this.link.stop();

  /** Waits for a link as long as it takes. */
  public send(command: ChatCommandDto): void {
    this.unanswered.set(command.id, command);
    if (this.isSubscribed) this.stream?.send(command);
  }

  /** It may have reached the machine already. */
  public forget(commandId: string): void {
    this.unanswered.delete(commandId);
  }

  private subscribe(stream: MessageStream): void {
    this.stream = stream;
    this.isSubscribed = false;
    this.subscriptionId = crypto.randomUUID();
    stream.send({
      id: this.subscriptionId,
      command: ChatCommand.Subscribe,
      data: { protocolVersion: CHATS_PROTOCOL_VERSION, cursor: this.cursor },
    });
  }

  private receive(message: unknown): void {
    // A newer daemon may send events this client does not know.
    const { data: event } = chatEventSchema.safeParse(message);
    if (!event) return;

    switch (event.event) {
      case ChatEvent.ProtocolUnsupported:
        return this.link.fail(
          event.data.protocolVersion < CHATS_PROTOCOL_VERSION
            ? LinkProblem.MachineOutdated
            : LinkProblem.ClientOutdated,
        );
      case ChatEvent.CommandAccepted:
        if (event.data.commandId === this.subscriptionId)
          return this.sendUnanswered();
        this.unanswered.delete(event.data.commandId);
        break;
      case ChatEvent.CommandRejected:
        if (event.data.commandId === this.subscriptionId)
          return this.link.fail(LinkProblem.ChatsUnavailable);
        this.unanswered.delete(event.data.commandId);
        break;
      case ChatEvent.ItemsLoaded:
      case ChatEvent.MemoryListed:
      case ChatEvent.MemoryLoaded:
      case ChatEvent.MemorySaved:
      case ChatEvent.McpServersListed:
      case ChatEvent.McpServerUpdated:
      case ChatEvent.McpServerRemoved:
      case ChatEvent.McpServerChecked:
      case ChatEvent.McpSignInStarted:
      case ChatEvent.SkillsListed:
      case ChatEvent.SkillsFound:
      case ChatEvent.SkillPreviewed:
      case ChatEvent.SkillFileLoaded:
      case ChatEvent.SkillInstalled:
      case ChatEvent.SkillRemoved:
        this.unanswered.delete(event.data.commandId);
        break;
      case ChatEvent.Snapshot:
        this.cursor = event.data.cursor;
        // It replaces the loaded items, and an older page alone would leave a gap.
        for (const [id, { command, data }] of this.unanswered)
          if (command === ChatCommand.LoadItems && data.beforePosition !== null)
            this.unanswered.delete(id);
        break;
      case ChatEvent.MessageChunk:
      case ChatEvent.McpServersChanged:
        break;
      default:
        if (this.cursor) this.cursor = { ...this.cursor, seq: event.data.seq };
    }
    this.handlers.onEvent(event);
  }

  private sendUnanswered(): void {
    this.isSubscribed = true;
    for (const command of this.unanswered.values()) this.stream?.send(command);
  }
}
