import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { z } from 'zod';

import { deviceIdSchema } from '@murr/contracts/daemon/links';

import {
  DevicesStore,
  type RememberedDevices,
} from '../../application/ports/index.js';

const OWNER_ONLY_DIRECTORY = 0o700;
const OWNER_ONLY_FILE = 0o600;
const VERSION = 1;

const devicesFileSchema = z.object({
  version: z.literal(VERSION),
  machineId: z.uuid(),
  publicKeys: z.array(z.base64()),
});

/**
 * Отозванные лежат отдельно, по строке «номер машины, номер устройства», и файл
 * только дописывается: сбой испортит одну строку, а не память обо всех.
 */
export class DevicesStoreImpl extends DevicesStore {
  private readonly logger = new Logger('Links');
  private readonly path: string;
  private readonly revokedPath: string;

  constructor(private readonly directory: string) {
    super();
    this.path = join(directory, 'devices.json');
    this.revokedPath = join(directory, 'revoked-devices');
  }

  public override load(machineId: string): RememberedDevices | null {
    const list = this.loadList();
    const revoked = this.loadRevoked();
    const isOfAnother =
      (list && list.machineId !== machineId) ||
      revoked.some((one) => one.machineId !== machineId);
    if (isOfAnother) {
      this.delete();
      return null;
    }
    if (!list && revoked.length === 0) return null;
    return {
      machineId,
      publicKeys: list?.publicKeys ?? [],
      revokedDeviceIds: revoked.map(({ deviceId }) => deviceId),
    };
  }

  public override save({ revokedDeviceIds, ...list }: RememberedDevices): void {
    mkdirSync(this.directory, { recursive: true, mode: OWNER_ONLY_DIRECTORY });
    // Сначала отозванные: без них прежний список был бы опаснее.
    this.addRevoked(list.machineId, revokedDeviceIds);
    const temporaryPath = `${this.path}.${process.pid}.tmp`;
    try {
      writeFileSync(
        temporaryPath,
        JSON.stringify({ version: VERSION, ...list }, null, 2),
        { mode: OWNER_ONLY_FILE, flush: true },
      );
      renameSync(temporaryPath, this.path);
    } catch (error) {
      rmSync(temporaryPath, { force: true });
      throw error;
    }
  }

  public override forgetKeys(): void {
    rmSync(this.path, { force: true });
  }

  public override delete(): void {
    this.forgetKeys();
    rmSync(this.revokedPath, { force: true });
  }

  private loadList(): z.infer<typeof devicesFileSchema> | null {
    try {
      const content = read(this.path);
      return content === null
        ? null
        : devicesFileSchema.parse(JSON.parse(content));
    } catch (error) {
      this.logger.warn(
        `Cannot use ${this.path}, the devices will come from the server: ${error}`,
      );
      return null;
    }
  }

  private loadRevoked(): { machineId: string; deviceId: string }[] {
    try {
      const lines = read(this.revokedPath)?.split('\n') ?? [];
      return lines.flatMap((line) => {
        const [machineId, deviceId] = line.split(' ');
        const isWhole =
          z.uuid().safeParse(machineId).success &&
          deviceIdSchema.safeParse(deviceId).success;
        return isWhole ? [{ machineId: machineId!, deviceId: deviceId! }] : [];
      });
    } catch (error) {
      this.logger.error(`Cannot read ${this.revokedPath}: ${error}`);
      return [];
    }
  }

  private addRevoked(machineId: string, deviceIds: readonly string[]): void {
    const known = new Set(this.loadRevoked().map(({ deviceId }) => deviceId));
    const added = deviceIds.filter((id) => !known.has(id));
    if (added.length === 0) return;
    const lines = added.map((id) => `${machineId} ${id}\n`);
    // С новой строки: прежняя запись могла оборваться на середине.
    appendFileSync(this.revokedPath, `\n${lines.join('')}`, {
      mode: OWNER_ONLY_FILE,
      flush: true,
    });
  }
}

const read = (path: string): string | null => {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return null;
    throw error;
  }
};
