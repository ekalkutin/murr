import { stat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

import { Injectable, Logger } from '@nestjs/common';

import {
  RuntimeKind,
  type MachineAgentDto,
} from '@murr/contracts/server/machines';

import { containsPath } from '../../../../shared/contains-path.js';
import { AgentFolders, KnownAgents } from '../../../agents/index.js';
import { AgentConnections, type AgentConnection } from '../../../mcp/index.js';
import {
  describeMemory,
  MEMORY_INSTRUCTIONS,
  MemoryException,
  MemoryFolder,
} from '../../../memory/index.js';
import {
  OpenRuntimeSessionUseCase,
  RuntimeSessionNotFoundException,
  RuntimeUpdatingException,
  WaitForRuntimeUpdateUseCase,
  type OpenRuntimeSessionOptions,
  type RuntimeSession,
} from '../../../runtime/index.js';
import { SkillException, SkillsFolder } from '../../../skills/index.js';
import { AgentNotHere } from '../../application/exceptions/index.js';
import {
  AgentRuntime,
  RuntimeSessionNotFound,
  RuntimeUpdating,
  type AgentSession,
  type OpenSessionOptions,
} from '../../application/ports/index.js';
import { readAgentsMd } from '../agents-md.js';

import { AgentSessionImpl, hashOf } from './agent-session.impl.js';

const AGENT_TIMEOUT_MS = 10_000;

@Injectable()
export class AgentRuntimeImpl extends AgentRuntime {
  private readonly logger = new Logger('Chats');

  constructor(
    private readonly agents: KnownAgents,
    private readonly folders: AgentFolders,
    private readonly mcp: AgentConnections,
    private readonly openRuntimeSession: OpenRuntimeSessionUseCase,
    private readonly waitForRuntimeUpdate: WaitForRuntimeUpdateUseCase,
  ) {
    super();
  }

  public override async open(
    options: OpenSessionOptions,
  ): Promise<AgentSession> {
    const { agentId } = options;
    const agent = await this.agents.waitFor(agentId, AGENT_TIMEOUT_MS);
    if (!agent) throw new AgentNotHere();

    const folder = await this.folders.provide(agentId);
    const { available, missing } = await this.checkFolders(agent);
    const instructions = instructionsFor(agent, folder);
    const skills = new SkillsFolder(folder);
    const skillsVersion = this.versionOf(skills, agent.name);
    const mcpVersion = this.mcp.versionFor(agentId);
    const connection = await this.mcp.open(agentId);
    const session = await this.openSession(
      agent,
      {
        instructions,
        folder,
        additionalFolders: available,
        mcpServers: connection.servers,
      },
      options,
    ).catch((error: unknown) => {
      connection.close();
      throw error;
    });
    session.events.subscribe({
      error: connection.close,
      complete: connection.close,
    });

    const memory = new MemoryFolder(folder);
    return new AgentSessionImpl(session, {
      introduction: [
        describeFolders(folder, available, missing),
        describeMissingServers(connection),
      ]
        .filter(Boolean)
        .join('\n\n'),
      runtimeKind: agent.runtimeKind,
      permissionMode: agent.permissionMode,
      instructions: () =>
        instructionsFor(this.agents.find(agentId) ?? agent, folder),
      instructionsHash: options.sessionId
        ? options.instructionsHash
        : hashOf(instructions),
      memory: () => this.readMemory(memory, agent.name),
      memoryHash: options.sessionId ? options.memoryHash : null,
      permissionModes: this.agents.permissionModeOf(agentId),
      hasNewSettings: () => {
        const current = this.agents.find(agentId);
        return (
          !current ||
          !isDeepStrictEqual(toSettings(current), toSettings(agent)) ||
          this.versionOf(skills, agent.name) !== skillsVersion ||
          this.mcp.versionFor(agentId) !== mcpVersion
        );
      },
      hasLostAccess: () => {
        if (connection.hasLostProgram()) return true;
        const current = this.agents.find(agentId);
        return (
          !!current &&
          available.some(
            (folder) =>
              !current.folders.some((left) => containsPath(left, folder)),
          )
        );
      },
    });
  }

  public override async whenUpdated(
    agentId: string,
    signal: AbortSignal,
  ): Promise<void> {
    const agent = this.agents.find(agentId);
    if (agent)
      await this.waitForRuntimeUpdate.execute(agent.runtimeKind, signal);
  }

  private async openSession(
    { runtimeKind, permissionMode }: MachineAgentDto,
    settings: Pick<
      OpenRuntimeSessionOptions,
      'instructions' | 'folder' | 'additionalFolders' | 'mcpServers'
    >,
    { sessionId, signal }: OpenSessionOptions,
  ): Promise<RuntimeSession> {
    try {
      return await this.openRuntimeSession.execute(runtimeKind, {
        ...settings,
        permissionMode,
        hasMemory: true,
        sessionId: sessionId ?? undefined,
        signal,
      });
    } catch (error) {
      if (error instanceof RuntimeSessionNotFoundException)
        throw new RuntimeSessionNotFound(error.message, { cause: error });
      if (error instanceof RuntimeUpdatingException)
        throw new RuntimeUpdating(error.message, { cause: error });
      throw error;
    }
  }

  /** Без памяти агент работать может, поэтому сообщение всё равно уходит. */
  private readMemory(
    memory: MemoryFolder,
    name: string,
  ): string | null | undefined {
    try {
      return describeMemory(memory.readMain());
    } catch (error) {
      const reason = error instanceof MemoryException ? error.message : error;
      this.logger.warn(`${name} works without its memory: ${reason}`);
      return undefined;
    }
  }

  /** Новые skills Claude и Codex находят, только когда открывают сессию. */
  private versionOf(skills: SkillsFolder, name: string): string | null {
    try {
      return skills.version();
    } catch (error) {
      const reason = error instanceof SkillException ? error.message : error;
      this.logger.warn(`Could not read the skills of ${name}: ${reason}`);
      return null;
    }
  }

  /** С пропавшей папкой сессия не открылась бы вовсе. */
  private async checkFolders({ name, folders }: MachineAgentDto) {
    const available: string[] = [];
    const missing: string[] = [];
    for (const folder of folders)
      ((await isFolder(folder)) ? available : missing).push(folder);
    if (missing.length)
      this.logger.warn(`${name} works without ${missing.join(', ')}`);
    return { available, missing };
  }
}

const isFolder = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
};

const instructionsFor = (
  { name, instructions, runtimeKind }: MachineAgentDto,
  folder: string,
): string =>
  [
    introductionOf(name),
    MEMORY_INSTRUCTIONS,
    runtimeKind === RuntimeKind.Codex && describeAgentsMd(folder),
    instructions,
  ]
    .filter(Boolean)
    .join('\n\n');

/** Личной папке Codex у нас не доверяет и её `AGENTS.md` сам не читает. */
const describeAgentsMd = (folder: string): string => {
  const text = readAgentsMd(folder);
  return text && `The AGENTS.md of your folder:\n${text}`;
};

const introductionOf = (name: string): string =>
  `You are ${name}, an agent of Murr. You talk to one person, who reads only your replies.
Your current folder belongs to you. The user may give you other folders, a message tells which. Before you work in one of them, read its AGENTS.md and CLAUDE.md, if there are any, and follow them there.
Other chats with you may work in the same folders right now. Read a file again before you change it, and never undo or overwrite changes you did not make. Do not switch branches, reset, stash or rewrite git history unless the user asks.`;

/**
 * Пути приходят с сообщением, а не в инструкциях: те при продолжении сессии
 * остаются прежними.
 */
const describeFolders = (
  folder: string,
  available: string[],
  missing: string[],
): string =>
  [
    `<murr-folders>`,
    `Your folder: ${folder}`,
    `Other folders you may work in: ${available.join(', ') || 'none'}`,
    ...(missing.length ? [`Not found now: ${missing.join(', ')}`] : []),
    `</murr-folders>`,
  ].join('\n');

/** Иначе агент решил бы, что сервера нет, и стал искать обходной путь. */
const describeMissingServers = ({
  needingSignIn,
  notFound,
}: AgentConnection): string | null => {
  if (!needingSignIn.length && !notFound.length) return null;
  return [
    '<murr-mcp-servers>',
    'The user gave you these MCP servers too, but they do not work now. If you need one, tell the user.',
    ...(needingSignIn.length
      ? [
          `The user has to sign in to them in the settings of Murr: ${needingSignIn.join(', ')}`,
        ]
      : []),
    ...(notFound.length
      ? [`Their programs are not installed: ${notFound.join(', ')}`]
      : []),
    '</murr-mcp-servers>',
  ].join('\n');
};

/** Из-за остального, например описания, начинать сессию заново незачем. */
const toSettings = ({
  name,
  instructions,
  runtimeKind,
  folders,
}: MachineAgentDto) => ({ name, instructions, runtimeKind, folders });
