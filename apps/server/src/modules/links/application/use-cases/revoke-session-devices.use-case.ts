import { Injectable } from '@nestjs/common';

import type { SessionEnding } from '../../../identity/index.js';
import { DeviceRepository } from '../ports/index.js';

/** Работает в транзакции, которая заканчивает вход. */
@Injectable()
export class RevokeSessionDevicesUseCase {
  constructor(private readonly devices: DeviceRepository) {}

  public async execute({ accountId, sessionId }: SessionEnding): Promise<void> {
    await this.devices.lockByOwner(accountId);
    if (sessionId) await this.devices.revokeBySession(sessionId);
    else await this.devices.revokeAll(accountId);
  }
}
