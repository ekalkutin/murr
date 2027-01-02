import { stat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

import { Injectable, Logger } from '@nestjs/common';

import type { MachineAgentDto } from '@murr/contracts/server/machines';

import { containsPath } from '../../../../shared/contains-path.js';
import { AgentFolders, KnownAgents } from '../../../agents/index.js';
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

import { AgentSessionImpl, hashOf } from './agent-session.impl.js';

const AGENT_TIMEOUT_MS = 10_000;

@Injectable()
export class AgentRuntimeImpl extends AgentRuntime {
  private readonly logger = new Logger('Chats');

  constructor(
    private readonly agents: KnownAgents,
    private readonly folders: AgentFolders,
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
    const instructions = instructionsFor(agent);
    const skills = new SkillsFolder(folder);
    const skillsVersion = this.versionOf(skills, agent.name);
    const session = await this.openSession(
      agent,
      instructions,
      folder,
      available,
      options,
    );

    const memory = new MemoryFolder(folder);
    return new AgentSessionImpl(session, {
      introduction: describeFolders(folder, available, missing),
      runtimeKind: agent.runtimeKind,
      permissionMode: agent.permissionMode,
      instructions: () => instructionsFor(this.agents.find(agentId) ?? agent),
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
          this.versionOf(skills, agent.name) !== skillsVersion
        );
      },
      hasLostFolder: () => {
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
    instructions: string,
    folder: string,
    additionalFolders: string[],
    { sessionId, signal }: OpenSessionOptions,
  ): Promise<RuntimeSession> {
    try {
      return await this.openRuntimeSession.execute(runtimeKind, {
        folder,
        additionalFolders,
        permissionMode,
        instructions,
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

const instructionsFor = ({ name, instructions }: MachineAgentDto): string =>
  [introductionOf(name), MEMORY_INSTRUCTIONS, instructions]
    .filter(Boolean)
    .join('\n\n');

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

/** Из-за остального, например описания, начинать сессию заново незачем. */
const toSettings = ({
  name,
  instructions,
  runtimeKind,
  folders,
}: MachineAgentDto) => ({ name, instructions, runtimeKind, folders });
