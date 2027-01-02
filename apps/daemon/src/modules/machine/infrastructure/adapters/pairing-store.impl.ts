import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import { PairingUnreadable } from '../../application/exceptions/index.js';
import { PairingStore } from '../../application/ports/index.js';
import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';

const OWNER_ONLY_DIRECTORY = 0o700;
const OWNER_ONLY_FILE = 0o600;

const machineFileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  serverUrl: z.url(),
  privateKey: z.string(),
  accountId: z.uuid().nullable().default(null),
});
type MachineFile = z.infer<typeof machineFileSchema>;

export class PairingStoreImpl extends PairingStore {
  private readonly path: string;

  constructor(private readonly directory: string) {
    super();
    this.path = join(directory, 'machine.json');
  }

  public override async load(): Promise<Machine | null> {
    const content = await this.read();
    if (content === null) return null;

    try {
      const { privateKey, ...file } = machineFileSchema.parse(
        JSON.parse(content),
      );
      return new Machine({ ...file, key: MachineKey.fromPem(privateKey) });
    } catch (error) {
      throw new PairingUnreadable(this.path, { cause: error });
    }
  }

  public override async save(machine: Machine): Promise<void> {
    const { id, name, serverUrl, key, accountId } = machine;
    const file: MachineFile = {
      id,
      name,
      serverUrl,
      privateKey: key.toPem(),
      accountId,
    };
    const temporaryPath = `${this.path}.${process.pid}.tmp`;

    await mkdir(this.directory, {
      recursive: true,
      mode: OWNER_ONLY_DIRECTORY,
    });
    await writeFile(temporaryPath, JSON.stringify(file, null, 2), {
      mode: OWNER_ONLY_FILE,
    });
    await rename(temporaryPath, this.path);
  }

  public override async rememberAccount(
    { id }: Machine,
    accountId: string,
  ): Promise<void> {
    // Пока daemon работал, машину могли привязать заново.
    const stored = await this.load();
    if (stored?.id === id && !stored.accountId)
      await this.save(new Machine({ ...stored, accountId }));
  }

  public override async delete(machine: Machine): Promise<void> {
    // Пока daemon работал, машину могли привязать заново.
    const stored = await this.load();
    if (stored?.id === machine.id) await rm(this.path);
  }

  private async read(): Promise<string | null> {
    try {
      return await readFile(this.path, 'utf8');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        return null;
      throw error;
    }
  }
}
