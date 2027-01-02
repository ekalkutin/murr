import { z } from 'zod';

import { MessageDelivery } from './dto/chat-item.dto.ts';
import {
  McpLimits,
  mcpReturnSchema,
  mcpServerNameSchema,
  newMcpConnectionSchema,
} from './dto/mcp-server.dto.ts';
import { memoryFileSchema, memoryHashSchema } from './dto/memory.dto.ts';
import { questionAnswersSchema } from './dto/question-form.dto.ts';
import {
  skillFilePathSchema,
  SkillLimits,
  skillNameSchema,
  skillSourceSchema,
} from './dto/skill.dto.ts';
import { ChatsLimits } from './validation.ts';

export const ChatCommand = {
  Subscribe: 'subscribe',
  LoadItems: 'load-items',
  /**
   * With `mainChatIdOf(agentId)` starts the main chat. If another device has
   * already started it, the message goes there as with `send-message`.
   */
  CreateChat: 'create-chat',
  /**
   * Joins the current run if there is one, otherwise starts a run in the same
   * runtime session. So a message also continues an interrupted work, without
   * `continue-run`. Undelivered messages of earlier runs are left behind, only
   * `resend-message` passes them.
   *
   * Open questions of the agent become skipped first, but open approvals stay,
   * and the message waits for them as `MessageDelivery.Pending`.
   */
  SendMessage: 'send-message',
  /**
   * Passes one message again, as `send-message` would. The message keeps its id
   * and place in the chat, but moves to the current or a new run.
   *
   * If it was not the first task of an interrupted or failed run, the agent is
   * first asked to continue the work of that run.
   */
  ResendMessage: 'resend-message',
  /** Accepted for a finished run too: it may end while the command is on its way. */
  StopRun: 'stop-run',
  /**
   * Starts a new run that picks up the work of a failed or interrupted one. It
   * passes the undelivered messages of that run to the agent, not of earlier ones.
   * Rejected while `unknownMessageId` of the chat is set.
   */
  ContinueRun: 'continue-run',
  AnswerApproval: 'answer-approval',
  AnswerQuestions: 'answer-questions',
  /**
   * Never moves the mark back, and never beyond `latestAgentMessagePosition`, so
   * later messages stay unread.
   */
  MarkRead: 'mark-read',
  /**
   * Takes a chat out of the way, nothing is deleted. Rejected for the main chat
   * and while the agent works in the chat or waits for an answer. Accepted for an
   * archived chat too.
   */
  ArchiveChat: 'archive-chat',
  /**
   * Accepted for a chat that is not archived too. Anything new in an archived chat
   * restores it without this command: a message, a continued run, late work of the
   * agent.
   */
  RestoreChat: 'restore-chat',
  /**
   * The memory of an agent is files on its machine. These commands work also
   * before the first chat with the agent, and what they carry is not saved with
   * the chats. `list-memory` is answered with `memory-listed`.
   */
  ListMemory: 'list-memory',
  /** Answered with `memory-loaded`, also if there is no such file yet. */
  LoadMemory: 'load-memory',
  /**
   * Replaces the whole file, an empty text deletes it. Answered with
   * `memory-saved`. Rejected with `MEMORY_CHANGED` if the file is not what the
   * user started from, unless it already has this text: so the same command can
   * be sent again.
   */
  SaveMemory: 'save-memory',
  /**
   * MCP servers belong to the machine, not to an agent. Nothing about them is
   * saved with the chats. Answered with `mcp-servers-listed`.
   */
  ListMcpServers: 'list-mcp-servers',
  /**
   * Adds a server or replaces the one with this id. Agents get the change with
   * their next message. Answered with `mcp-server-updated`.
   *
   * Another address drops the sign-in, and its keys and the secret of the app have
   * to be given again: `null` is rejected with `MCP_SECRET_NEEDED`.
   */
  SaveMcpServer: 'save-mcp-server',
  /**
   * Also signs out. Agents lose a server with an address at once, and a program
   * when they finish their work. Answered with `mcp-server-removed`, also if there
   * is no such server.
   */
  RemoveMcpServer: 'remove-mcp-server',
  /** Connects as an agent would. Answered with `mcp-server-checked`. */
  CheckMcpServer: 'check-mcp-server',
  /**
   * Answered with `mcp-sign-in-started`. The sign-in waits for 10 minutes. If the
   * same browser is open on the machine, a `loopback` one finishes by itself, and
   * the client learns it from `mcp-servers-changed`.
   */
  StartMcpSignIn: 'start-mcp-sign-in',
  /** Answered with `mcp-server-updated`, also if it is sent again. */
  FinishMcpSignIn: 'finish-mcp-sign-in',
  /**
   * The machine forgets the tokens at once and then asks the service to revoke
   * them. Answered with `mcp-server-updated`.
   */
  SignOutMcpServer: 'sign-out-mcp-server',
  /**
   * Only the skills added here, not those of the user and of projects. Nothing
   * about skills is saved with the chats. Answered with `skills-listed`.
   */
  ListSkills: 'list-skills',
  /**
   * The machine downloads the repository without the login of the user. Answered
   * with `skills-found`, which has at least one skill.
   */
  FindSkills: 'find-skills',
  /** What the user has to see before `install-skill`. Answered with `skill-previewed`. */
  PreviewSkill: 'preview-skill',
  /** Answered with `skill-file-loaded`. */
  LoadSkillFile: 'load-skill-file',
  /**
   * Works from the next message in every chat of the agent. Answered with
   * `skill-installed`, also if the agent already has this skill from this commit.
   */
  InstallSkill: 'install-skill',
  /** Answered with `skill-removed`, also if there is no such skill. */
  RemoveSkill: 'remove-skill',
} as const;
export type ChatCommand = (typeof ChatCommand)[keyof typeof ChatCommand];

/**
 * Everything up to `seq` is known. The daemon gets another `storeId` every time
 * it starts, so a database restored from a copy is not taken for the old one.
 */
export const chatsCursorSchema = z.object({
  storeId: z.uuid(),
  seq: z.int().nonnegative(),
});
export type ChatsCursorDto = z.infer<typeof chatsCursorSchema>;

/**
 * Comes first in every connection. The daemon accepts it after it has sent
 * everything the client missed.
 */
export const subscribeSchema = z.object({
  protocolVersion: z.int(),
  /** `null` asks for a snapshot. */
  cursor: chatsCursorSchema.nullable(),
});
export type SubscribeDto = z.infer<typeof subscribeSchema>;

export const loadItemsSchema = z.object({
  chatId: z.uuid(),
  /**
   * The position of the first item of the last loaded page, not of the earliest
   * item the client knows: changes bring items of other pages too. `null` loads
   * the latest items.
   */
  beforePosition: z.int().nonnegative().nullable(),
});
export type LoadItemsDto = z.infer<typeof loadItemsSchema>;

/** The client chooses the id to show the message before the daemon has it. */
export const newMessageSchema = z.object({
  id: z.uuid(),
  text: z
    .string()
    .max(ChatsLimits.messageMaxLength)
    .refine((text) => text.trim() !== ''),
});
export type NewMessageDto = z.infer<typeof newMessageSchema>;

export const createChatSchema = z.object({
  chatId: z.uuid(),
  agentId: z.uuid(),
  message: newMessageSchema,
});
export type CreateChatDto = z.infer<typeof createChatSchema>;

export const sendMessageSchema = z.object({
  chatId: z.uuid(),
  message: newMessageSchema,
});
export type SendMessageDto = z.infer<typeof sendMessageSchema>;

export const resendMessageSchema = z.object({
  messageId: z.uuid(),
  /**
   * `runId` and `delivery` are what the user saw when they chose to send it again.
   * Rejected if they have changed since: an `unknown` message may reach the agent
   * twice, and the user has to know that. `runId` tells a late repeat from a new
   * attempt, because a message becomes `unknown` at most once in a run.
   */
  runId: z.uuid(),
  delivery: z.enum(MessageDelivery).extract(['Undelivered', 'Unknown']),
});
export type ResendMessageDto = z.infer<typeof resendMessageSchema>;

export const stopRunSchema = z.object({ runId: z.uuid() });
export type StopRunDto = z.infer<typeof stopRunSchema>;

export const continueRunSchema = z.object({ runId: z.uuid() });
export type ContinueRunDto = z.infer<typeof continueRunSchema>;

export const answerApprovalSchema = z.object({
  approvalId: z.uuid(),
  optionId: z.string().min(1),
});
export type AnswerApprovalDto = z.infer<typeof answerApprovalSchema>;

export const answerQuestionsSchema = z.object({
  formId: z.uuid(),
  /** `null` skips the form. */
  answers: questionAnswersSchema.nullable(),
});
export type AnswerQuestionsDto = z.infer<typeof answerQuestionsSchema>;

export const markReadSchema = z.object({
  chatId: z.uuid(),
  /** Of the last item the user has seen. */
  position: z.int().nonnegative(),
});
export type MarkReadDto = z.infer<typeof markReadSchema>;

export const archiveChatSchema = z.object({ chatId: z.uuid() });
export type ArchiveChatDto = z.infer<typeof archiveChatSchema>;

export const restoreChatSchema = z.object({ chatId: z.uuid() });
export type RestoreChatDto = z.infer<typeof restoreChatSchema>;

export const listMemorySchema = z.object({ agentId: z.uuid() });
export type ListMemoryDto = z.infer<typeof listMemorySchema>;

export const loadMemorySchema = z.object({
  agentId: z.uuid(),
  file: memoryFileSchema,
});
export type LoadMemoryDto = z.infer<typeof loadMemorySchema>;

export const saveMemorySchema = z.object({
  agentId: z.uuid(),
  file: memoryFileSchema,
  text: z.string().max(ChatsLimits.memoryMaxLength),
  /** From the `memory-loaded` or `memory-saved` the user started from. */
  baseHash: memoryHashSchema,
});
export type SaveMemoryDto = z.infer<typeof saveMemorySchema>;

export const saveMcpServerSchema = z.object({
  /** A new one for a new server. */
  serverId: z.uuid(),
  name: mcpServerNameSchema,
  agentIds: z.array(z.uuid()).max(McpLimits.agentsMaxCount),
  connection: newMcpConnectionSchema,
});
export type SaveMcpServerDto = z.infer<typeof saveMcpServerSchema>;

const mcpServerIdSchema = z.object({ serverId: z.uuid() });

export const startMcpSignInSchema = mcpServerIdSchema.extend({
  return: mcpReturnSchema,
});
export type StartMcpSignInDto = z.infer<typeof startMcpSignInSchema>;

export const finishMcpSignInSchema = z.object({
  /**
   * The whole query of the callback page or of the address the user has pasted.
   * It has a one-time code: remove it from the address bar first.
   */
  query: z.string().min(1).max(McpLimits.returnMaxLength),
});
export type FinishMcpSignInDto = z.infer<typeof finishMcpSignInSchema>;

export const listSkillsSchema = z.object({ agentId: z.uuid() });

export const findSkillsSchema = z.object({
  /**
   * To a repository, or to a folder or `SKILL.md` on a branch or tag. Not to a
   * commit: GitHub also shows commits of forks there, as if they were from the
   * repository itself.
   */
  link: z.string().max(SkillLimits.linkMaxLength),
});

export const previewSkillSchema = z.object({ source: skillSourceSchema });

export const loadSkillFileSchema = z.object({
  source: skillSourceSchema,
  file: skillFilePathSchema,
});
export type LoadSkillFileDto = z.infer<typeof loadSkillFileSchema>;

export const installSkillSchema = z.object({
  agentId: z.uuid(),
  /** From the preview the user has seen. */
  source: skillSourceSchema,
});
export type InstallSkillDto = z.infer<typeof installSkillSchema>;

export const removeSkillSchema = z.object({
  agentId: z.uuid(),
  name: skillNameSchema,
});
export type RemoveSkillDto = z.infer<typeof removeSkillSchema>;

/**
 * Commands that change something run once, even if sent again with the same `id`.
 * The same `id` with other data is rejected with `ID_TAKEN`.
 * The daemon rejects an invalid command by its `id`, and without an `id` it
 * closes the connection.
 */
export const commandIdSchema = z.object({ id: z.uuid() });

/**
 * What a daemon reads before it knows the version of the client. Stays the same
 * in every protocol version, as does `ProtocolUnsupported` in the answer.
 */
export const protocolVersionSchema = commandIdSchema.extend({
  command: z.literal(ChatCommand.Subscribe),
  data: subscribeSchema.pick({ protocolVersion: true }),
});

export const chatCommandSchema = z.discriminatedUnion('command', [
  commandIdSchema.extend({
    command: z.literal(ChatCommand.Subscribe),
    data: subscribeSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.LoadItems),
    data: loadItemsSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.CreateChat),
    data: createChatSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.SendMessage),
    data: sendMessageSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.ResendMessage),
    data: resendMessageSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.StopRun),
    data: stopRunSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.ContinueRun),
    data: continueRunSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.AnswerApproval),
    data: answerApprovalSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.AnswerQuestions),
    data: answerQuestionsSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.MarkRead),
    data: markReadSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.ArchiveChat),
    data: archiveChatSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.RestoreChat),
    data: restoreChatSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.ListMemory),
    data: listMemorySchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.LoadMemory),
    data: loadMemorySchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.SaveMemory),
    data: saveMemorySchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.ListMcpServers),
    data: z.object({}),
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.SaveMcpServer),
    data: saveMcpServerSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.RemoveMcpServer),
    data: mcpServerIdSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.CheckMcpServer),
    data: mcpServerIdSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.StartMcpSignIn),
    data: startMcpSignInSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.FinishMcpSignIn),
    data: finishMcpSignInSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.SignOutMcpServer),
    data: mcpServerIdSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.ListSkills),
    data: listSkillsSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.FindSkills),
    data: findSkillsSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.PreviewSkill),
    data: previewSkillSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.LoadSkillFile),
    data: loadSkillFileSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.InstallSkill),
    data: installSkillSchema,
  }),
  commandIdSchema.extend({
    command: z.literal(ChatCommand.RemoveSkill),
    data: removeSkillSchema,
  }),
]);
export type ChatCommandDto = z.infer<typeof chatCommandSchema>;
