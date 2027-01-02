import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import type { MachineDevicesDto } from '@murr/contracts/server/machines';
import { deviceIdOf } from '@murr/link';

import { DevicesStore } from './ports/index.js';

/**
 * Устройства, которым можно подключаться. Их называет сервер, но решает по этому
 * списку сама машина, и помнит его без сервера.
 */
@Injectable()
export class AllowedDevices {
  /** Список изменился, кого-то могли отозвать. */
  public readonly changes = new Subject<void>();
  private readonly logger = new Logger('Links');
  private machineId: string | null = null;
  private keys: ReadonlyMap<string, string> = new Map();
  /** Сервер из старой копии мог бы снова назвать их разрешёнными. */
  private revoked: ReadonlySet<string> = new Set();
  /** Номера считаются не сразу, а списки нужно применять по порядку. */
  private latest: Promise<void> = Promise.resolve();

  constructor(private readonly store: DevicesStore) {}

  public open(machineId: string): Promise<void> {
    return this.enqueue(async () => {
      const remembered = this.store.load(machineId);
      this.machineId = machineId;
      this.revoked = new Set(remembered?.revokedDeviceIds);
      this.keys = await this.allow(remembered?.publicKeys ?? []);
      this.changes.next();
    });
  }

  /** Список сервера заменяет прежний, а отозванные остаются навсегда. */
  public update(machineId: string, devices: MachineDevicesDto): Promise<void> {
    return this.enqueue(async () => {
      if (this.machineId !== machineId) return;
      const known = this.keys;
      this.revoked = new Set([...this.revoked, ...devices.revokedDeviceIds]);
      this.keys = await this.allow(devices.publicKeys);
      for (const id of this.keys.keys())
        if (!known.has(id))
          this.logger.log(`Device ${shortId(id)} may connect from now on`);
      // Связь отозванного закрываем, даже если диск не даёт запомнить список.
      this.changes.next();
      this.save(machineId);
    });
  }

  /** `null`, если устройству подключаться нельзя. */
  public keyOf(deviceId: string): string | null {
    return this.keys.get(deviceId) ?? null;
  }

  /** Навсегда, даже если сервер об этом забыл. */
  public isRevoked(deviceId: string): boolean {
    return this.revoked.has(deviceId);
  }

  /** Ждёт списка, который пришёл раньше этого вызова. */
  public settled(): Promise<void> {
    return this.latest;
  }

  public forget(): Promise<void> {
    return this.enqueue(async () => {
      this.machineId = null;
      this.keys = new Map();
      this.revoked = new Set();
      this.changes.next();
      this.store.delete();
    });
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    const current = this.latest.then(work);
    this.latest = current.catch((error: unknown) =>
      this.logger.error('Could not apply the list of devices', error),
    );
    return current;
  }

  private async allow(
    publicKeys: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    const entries = await Promise.all(
      publicKeys.map(async (key) => [await deviceIdOf(key), key] as const),
    );
    return new Map(entries.filter(([id]) => !this.revoked.has(id)));
  }

  private save(machineId: string): void {
    try {
      this.store.save({
        machineId,
        publicKeys: [...this.keys.values()],
        revokedDeviceIds: [...this.revoked],
      });
    } catch (error) {
      this.logger.warn(`Could not save the devices: ${error}`);
      // В прежнем файле могло остаться устройство, которое уже отозвали.
      this.store.forgetKeys();
    }
  }
}

export const shortId = (deviceId: string): string => deviceId.slice(0, 8);
