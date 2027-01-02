import { hash } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import {
  ChatsErrorCode,
  type LoadMemoryDto,
  type SaveMemoryDto,
} from '@murr/contracts/daemon/chats';

import { AgentFolders, KnownAgents } from '../../../agents/index.js';
import {
  MemoryException,
  MemoryFolder,
  MemoryProblem,
} from '../../../memory/index.js';
import { AgentFilesRejected } from '../../application/exceptions/index.js';
import { AgentMemory } from '../../application/ports/index.js';

const CODES: Record<MemoryProblem, ChatsErrorCode> = {
  [MemoryProblem.Changed]: ChatsErrorCode.MemoryChanged,
  [MemoryProblem.TooLarge]: ChatsErrorCode.MemoryTooLarge,
  [MemoryProblem.Full]: ChatsErrorCode.MemoryFull,
  [MemoryProblem.Unreadable]: ChatsErrorCode.MemoryUnreadable,
  [MemoryProblem.EditInvalid]: ChatsErrorCode.InvalidCommand,
};

@Injectable()
export class AgentMemoryImpl extends AgentMemory {
  constructor(
    private readonly agents: KnownAgents,
    private readonly folders: AgentFolders,
  ) {
    super();
  }

  public override list(agentId: string) {
    return this.use(agentId, async (memory) => memory.list());
  }

  public override load({ agentId, file }: LoadMemoryDto) {
    return this.use(agentId, async (memory) => {
      const text = memory.read(file);
      return { text: text ?? '', hash: hashOf(text) };
    });
  }

  public override save({ agentId, file, text, baseHash }: SaveMemoryDto) {
    return this.use(agentId, async (memory) => {
      const saved = await memory.change(file, (current) => {
        // Команду могли прислать ещё раз, не дождавшись ответа.
        const isSaved = text === (current ?? '');
        if (!isSaved && hashOf(current) !== baseHash)
          throw new MemoryException(
            MemoryProblem.Changed,
            `${file} has changed since it was loaded`,
          );
        return text;
      });
      return { hash: hashOf(saved) };
    });
  }

  private async use<Result>(
    agentId: string,
    action: (memory: MemoryFolder) => Promise<Result>,
  ): Promise<Result> {
    // Папку удалённого агента создавать заново нельзя.
    if (!this.agents.find(agentId))
      throw new AgentFilesRejected(ChatsErrorCode.AgentNotFound);
    try {
      return await action(
        new MemoryFolder(await this.folders.provide(agentId)),
      );
    } catch (error) {
      if (error instanceof MemoryException)
        throw new AgentFilesRejected(CODES[error.problem]);
      throw error;
    }
  }
}

const hashOf = (text: string | null): string | null =>
  text === null ? null : hash('sha256', text);
