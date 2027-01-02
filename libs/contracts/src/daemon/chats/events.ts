import { z } from 'zod';

import { chatsCursorSchema } from './commands.ts';
import { receivedChatItemSchema } from './dto/chat-item.dto.ts';
import { chatSchema } from './dto/chat.dto.ts';
import {
  McpCheckResult,
  mcpServerSchema,
  mcpToolSchema,
} from './dto/mcp-server.dto.ts';
import { memoryFileInfoSchema, memoryHashSchema } from './dto/memory.dto.ts';
import { runSchema } from './dto/run.dto.ts';
import {
  foundSkillSchema,
  installedSkillSchema,
  skillPreviewSchema,
} from './dto/skill.dto.ts';
import { ChatsErrorCode } from './errors.ts';

/**
 * Events can be larger than one message of the transport, for example 50 items
 * with long texts. The transport splits and joins them, nothing here does.
 */
export const ChatEvent = {
  /** Answers `subscribe` when the versions differ. One side has to be updated. */
  ProtocolUnsupported: 'protocol-unsupported',
  CommandAccepted: 'command-accepted',
  CommandRejected: 'command-rejected',
  /**
   * Replaces everything the client knows, including loaded items and runs, but not
   * its commands without an answer: it sends them again with the same `id`.
   */
  Snapshot: 'snapshot',
  /** Answers `load-items`. */
  ItemsLoaded: 'items-loaded',
  ChatChanged: 'chat-changed',
  /** Its runs and items are deleted too. */
  ChatDeleted: 'chat-deleted',
  RunChanged: 'run-changed',
  /** Also brings new items, such as the start of a message of the agent. */
  ItemChanged: 'item-changed',
  MessageChunk: 'message-chunk',
  MemoryListed: 'memory-listed',
  MemoryLoaded: 'memory-loaded',
  MemorySaved: 'memory-saved',
  McpServersListed: 'mcp-servers-listed',
  /**
   * Comes to every client by itself when a server was changed, also by another
   * device, or a service has ended a sign-in. Has all servers.
   */
  McpServersChanged: 'mcp-servers-changed',
  McpServerUpdated: 'mcp-server-updated',
  McpServerRemoved: 'mcp-server-removed',
  McpServerChecked: 'mcp-server-checked',
  McpSignInStarted: 'mcp-sign-in-started',
  SkillsListed: 'skills-listed',
  SkillsFound: 'skills-found',
  SkillPreviewed: 'skill-previewed',
  SkillFileLoaded: 'skill-file-loaded',
  SkillInstalled: 'skill-installed',
  SkillRemoved: 'skill-removed',
} as const;
export type ChatEvent = (typeof ChatEvent)[keyof typeof ChatEvent];

/**
 * Changes arrive in the order of `seq`. Numbers may be skipped: only the latest
 * change of each chat, run and item is kept. So a client that catches up may get
 * an item before its run, and both before their chat. If those have changed
 * too, they come before `subscribe` is accepted. A run the client has never had
 * comes with the page of its items.
 */
const changeSchema = z.object({ seq: z.int().positive() });

/** Stays the same in every protocol version. */
export const protocolUnsupportedSchema = z.object({
  commandId: z.uuid(),
  /** The version of the daemon. */
  protocolVersion: z.int(),
});
export type ProtocolUnsupportedDto = z.infer<typeof protocolUnsupportedSchema>;

export const itemsLoadedSchema = z.object({
  commandId: z.uuid(),
  /** By `position`, the earliest first. */
  items: z.array(receivedChatItemSchema),
  /** The runs of these items and those that started between them. */
  runs: z.array(runSchema),
  hasMore: z.boolean(),
});
export type ItemsLoadedDto = z.infer<typeof itemsLoadedSchema>;

/**
 * The next part of a message that has arrived with `item-changed`. It replaces
 * everything from `offset` on, so a chunk with offset 0 is the whole text. The
 * daemon sends one for every streaming message when a client subscribes.
 */
export const messageChunkSchema = z.object({
  chatId: z.uuid(),
  messageId: z.uuid(),
  /** In UTF-16 units, like `String.length`. */
  offset: z.int().nonnegative(),
  text: z.string(),
});
export type MessageChunkDto = z.infer<typeof messageChunkSchema>;

export const memoryListedSchema = z.object({
  commandId: z.uuid(),
  /** Only files that exist: the main one first, then topics by name. */
  files: z.array(memoryFileInfoSchema),
});
export type MemoryListedDto = z.infer<typeof memoryListedSchema>;

export const memoryLoadedSchema = z.object({
  commandId: z.uuid(),
  /** Empty if there is no file. May be over the limit: files are also edited by hand. */
  text: z.string(),
  hash: memoryHashSchema,
});
export type MemoryLoadedDto = z.infer<typeof memoryLoadedSchema>;

export const memorySavedSchema = z.object({
  commandId: z.uuid(),
  /** For the next `save-memory`. */
  hash: memoryHashSchema,
});
export type MemorySavedDto = z.infer<typeof memorySavedSchema>;

/** In the order they were added. */
const mcpServersSchema = z.array(mcpServerSchema);

export const mcpServerCheckedSchema = z.object({
  commandId: z.uuid(),
  result: z.enum(McpCheckResult),
  /** Empty unless it works. */
  tools: z.array(mcpToolSchema),
  /**
   * What the program or the server said when it failed, in its own words. Known
   * keys are hidden, and it may be long.
   */
  details: z.string().nullable(),
});
export type McpServerCheckedDto = z.infer<typeof mcpServerCheckedSchema>;

export const mcpSignInStartedSchema = z.object({
  commandId: z.uuid(),
  /** Of the service, to be opened in the same tab. Always HTTPS or the server itself. */
  url: z.url({ protocol: /^https?$/ }),
});

export const skillsListedSchema = z.object({
  commandId: z.uuid(),
  /** By name. */
  skills: z.array(installedSkillSchema),
});

export const skillsFoundSchema = z.object({
  commandId: z.uuid(),
  /** By path, not more than `skillsPerLinkMaxCount`. */
  skills: z.array(foundSkillSchema).min(1),
});

export const skillPreviewedSchema = z.object({
  commandId: z.uuid(),
  skill: skillPreviewSchema,
});

export const skillFileLoadedSchema = z.object({
  commandId: z.uuid(),
  /** `null` if it is not text or is over `shownFileMaxBytes`. */
  text: z.string().nullable(),
});

export const skillInstalledSchema = z.object({
  commandId: z.uuid(),
  skill: installedSkillSchema,
});

export const chatEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal(ChatEvent.ProtocolUnsupported),
    data: protocolUnsupportedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.CommandAccepted),
    data: z.object({ commandId: z.uuid() }),
  }),
  z.object({
    event: z.literal(ChatEvent.CommandRejected),
    data: z.object({ commandId: z.uuid(), code: z.enum(ChatsErrorCode) }),
  }),
  z.object({
    event: z.literal(ChatEvent.Snapshot),
    data: z.object({ cursor: chatsCursorSchema, chats: z.array(chatSchema) }),
  }),
  z.object({
    event: z.literal(ChatEvent.ItemsLoaded),
    data: itemsLoadedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.ChatChanged),
    data: changeSchema.extend({ chat: chatSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.ChatDeleted),
    data: changeSchema.extend({ chatId: z.uuid() }),
  }),
  z.object({
    event: z.literal(ChatEvent.RunChanged),
    data: changeSchema.extend({ run: runSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.ItemChanged),
    data: changeSchema.extend({ item: receivedChatItemSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.MessageChunk),
    data: messageChunkSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.MemoryListed),
    data: memoryListedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.MemoryLoaded),
    data: memoryLoadedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.MemorySaved),
    data: memorySavedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.McpServersListed),
    data: z.object({ commandId: z.uuid(), servers: mcpServersSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.McpServersChanged),
    data: z.object({ servers: mcpServersSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.McpServerUpdated),
    data: z.object({ commandId: z.uuid(), server: mcpServerSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.McpServerRemoved),
    data: z.object({ commandId: z.uuid() }),
  }),
  z.object({
    event: z.literal(ChatEvent.McpServerChecked),
    data: mcpServerCheckedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.McpSignInStarted),
    data: mcpSignInStartedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.SkillsListed),
    data: skillsListedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.SkillsFound),
    data: skillsFoundSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.SkillPreviewed),
    data: skillPreviewedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.SkillFileLoaded),
    data: skillFileLoadedSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.SkillInstalled),
    data: skillInstalledSchema,
  }),
  z.object({
    event: z.literal(ChatEvent.SkillRemoved),
    data: z.object({ commandId: z.uuid() }),
  }),
]);
export type ChatEventDto = z.infer<typeof chatEventSchema>;
