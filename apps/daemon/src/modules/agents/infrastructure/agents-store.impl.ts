import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { z } from 'zod';

import { machineAgentSchema } from '@murr/contracts/server/machines';

import {
  AgentsStore,
  type RememberedAgents,
} from '../application/agents-store.js';

const OWNER_ONLY_DIRECTORY = 0o700;
const OWNER_ONLY_FILE = 0o600;
const VERSION = 1;

const agentsFileSchema = z.object({
  version: z.literal(VERSION),
  machineId: z.uuid(),
  accountId: z.uuid(),
  agents: z.array(machineAgentSchema),
  projectFolders: z.array(z.string()),
  missing: z.array(machineAgentSchema),
});

export class AgentsStoreImpl extends AgentsStore {
  private readonly logger = new Logger('Agents');
  private readonly path: string;

  constructor(private readonly directory: string) {
    super();
    this.path = join(directory, 'agents.json');
  }

  public override load(machineId: string): RememberedAgents | null {
    try {
      const content = this.read();
      if (content === null) return null;

      const { version: _, ...remembered } = agentsFileSchema.parse(
        JSON.parse(content),
      );
      if (remembered.machineId === machineId) return remembered;

      this.delete();
    } catch (error) {
      this.logger.warn(
        `Cannot use ${this.path}, the agents will come from the server: ${error}`,
      );
    }
    return null;
  }

  public override save(agents: RememberedAgents): void {
    const temporaryPath = `${this.path}.${process.pid}.tmp`;
    mkdirSync(this.directory, { recursive: true, mode: OWNER_ONLY_DIRECTORY });
    try {
      writeFileSync(
        temporaryPath,
        JSON.stringify({ version: VERSION, ...agents }, null, 2),
        { mode: OWNER_ONLY_FILE, flush: true },
      );
      renameSync(temporaryPath, this.path);
    } catch (error) {
      rmSync(temporaryPath, { force: true });
      throw error;
    }
  }

  public override delete(): void {
    rmSync(this.path, { force: true });
  }

  private read(): string | null {
    try {
      return readFileSync(this.path, 'utf8');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        return null;
      throw error;
    }
  }
}
