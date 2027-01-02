import type { MachineAgentDto } from '@murr/contracts/server/machines';

export type RememberedAgents = Readonly<{
  machineId: string;
  accountId: string;
  agents: readonly MachineAgentDto[];
  projectFolders: readonly string[];
  /** Сервер о них не знает и ещё не решил, вернуть ли их. */
  missing: readonly MachineAgentDto[];
}>;

export abstract class AgentsStore {
  /** Негодный файл считает пустым: настоящий список придёт с сервера. */
  public abstract load(machineId: string): RememberedAgents | null;
  public abstract save(agents: RememberedAgents): void;
  public abstract delete(): void;
}
