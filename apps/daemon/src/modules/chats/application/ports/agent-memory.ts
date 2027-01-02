import type {
  LoadMemoryDto,
  MemoryFileInfoDto,
  MemoryLoadedDto,
  MemorySavedDto,
  SaveMemoryDto,
} from '@murr/contracts/daemon/chats';

/** Память агента в его папке. Отказывает исключением `AgentFilesRejected`. */
export abstract class AgentMemory {
  public abstract list(agentId: string): Promise<MemoryFileInfoDto[]>;
  public abstract load(
    request: LoadMemoryDto,
  ): Promise<Omit<MemoryLoadedDto, 'commandId'>>;
  public abstract save(
    request: SaveMemoryDto,
  ): Promise<Omit<MemorySavedDto, 'commandId'>>;
}
