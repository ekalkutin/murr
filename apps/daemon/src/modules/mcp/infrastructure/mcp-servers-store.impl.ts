import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { McpServersStore } from '../application/ports/index.js';
import { storedMcpServerSchema, type McpServer } from '../domain/mcp-server.js';

const OWNER_ONLY_DIRECTORY = 0o700;
const OWNER_ONLY_FILE = 0o600;
const VERSION = 1;

const fileSchema = z.object({
  version: z.literal(VERSION),
  machineId: z.uuid(),
  servers: z.array(storedMcpServerSchema),
});

export class McpServersStoreImpl extends McpServersStore {
  private readonly path: string;
  /** Пишет только один daemon, поэтому имя постоянное. */
  private readonly temporaryPath: string;

  constructor(private readonly directory: string) {
    super();
    this.path = join(directory, 'mcp.json');
    this.temporaryPath = `${this.path}.tmp`;
  }

  public override load(machineId: string): McpServer[] {
    this.deleteTemporary();
    const content = this.read();
    if (content === null) return [];

    const saved = this.parse(content);
    if (saved.machineId === machineId) return saved.servers;
    this.delete();
    return [];
  }

  public override save(machineId: string, servers: readonly McpServer[]): void {
    mkdirSync(this.directory, { recursive: true, mode: OWNER_ONLY_DIRECTORY });
    this.deleteTemporary();
    try {
      writeFileSync(
        this.temporaryPath,
        JSON.stringify({ version: VERSION, machineId, servers }, null, 2),
        { mode: OWNER_ONLY_FILE, flag: 'wx', flush: true },
      );
      renameSync(this.temporaryPath, this.path);
    } catch (error) {
      this.deleteTemporary();
      throw error;
    }
  }

  public override delete(): void {
    rmSync(this.path, { force: true });
    this.deleteTemporary();
  }

  /** Он остаётся, если daemon убили посреди записи. */
  private deleteTemporary(): void {
    rmSync(this.temporaryPath, { recursive: true, force: true });
  }

  /** Своими словами: в ошибке разбора бывает кусок файла с ключом. */
  private parse(content: string): z.infer<typeof fileSchema> {
    try {
      return fileSchema.parse(JSON.parse(content));
    } catch {
      throw new Error(`${this.path} is damaged`);
    }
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
