import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import {
  defer,
  filter,
  firstValueFrom,
  map,
  merge,
  NEVER,
  throwError,
  timeout,
} from 'rxjs';

import {
  LinkRefusal,
  type LinkAnswerDto,
  type LinkOfferDto,
} from '@murr/contracts/daemon/links';
import { LINK_ANSWER_TIMEOUT_MS } from '@murr/contracts/server/links';

import type { AccountId } from '../../../../shared/kernel/index.js';
import {
  FindMachineUseCase,
  MachineLinksChannel,
  MachineNotFound,
  MachineOffline,
  type MachineId,
} from '../../../machines/index.js';
import {
  DeviceNotFound,
  MachineNotAnswering,
  TooManyOffers,
} from '../exceptions/index.js';
import { DeviceRepository } from '../ports/index.js';

import { RevokeDeviceUseCase } from './revoke-device.use-case.js';

const OFFERS_AT_ONCE = 20;

/**
 * Передаёт машине предложение связи и возвращает её ответ. Содержимое чатов
 * сюда не попадает, предложение и ответ не сохраняем и в журнал не пишем.
 */
@Injectable()
export class OpenLinkUseCase {
  private readonly pending = new Map<string, number>();

  constructor(
    private readonly findMachine: FindMachineUseCase,
    private readonly devices: DeviceRepository,
    private readonly channel: MachineLinksChannel,
    private readonly revokeDevice: RevokeDeviceUseCase,
  ) {}

  public async execute(
    accountId: AccountId,
    machineId: MachineId,
    offer: LinkOfferDto,
  ): Promise<LinkAnswerDto> {
    const count = this.pending.get(accountId.value) ?? 0;
    if (count >= OFFERS_AT_ONCE) throw new TooManyOffers();

    this.pending.set(accountId.value, count + 1);
    try {
      return await this.pass(accountId, machineId, offer);
    } finally {
      const left = this.pending.get(accountId.value)! - 1;
      if (left > 0) this.pending.set(accountId.value, left);
      else this.pending.delete(accountId.value);
    }
  }

  private async pass(
    accountId: AccountId,
    machineId: MachineId,
    offer: LinkOfferDto,
  ): Promise<LinkAnswerDto> {
    const machine = await this.findMachine.execute(machineId);
    if (!machine?.ownerId.equals(accountId)) throw new MachineNotFound();

    const device = await this.devices.findById(offer.deviceId);
    if (!device?.isOwnedBy(accountId) || device.isRevoked)
      throw new DeviceNotFound();

    const requestId = randomUUID();
    const answer = this.channel.answered.pipe(
      filter(
        (answered) =>
          answered.requestId === requestId &&
          answered.machineId.equals(machineId),
      ),
      map((answered) => answered.answer),
      timeout({
        first: LINK_ANSWER_TIMEOUT_MS,
        with: () => throwError(() => new MachineNotAnswering()),
      }),
    );
    // Ответ может прийти сразу, поэтому сначала подписываемся на него.
    const request = defer(() => {
      if (!this.channel.openLink(machineId, requestId, offer))
        throw new MachineOffline();
      return NEVER;
    });
    const answered = await firstValueFrom(merge(answer, request));
    // Мы забыли об отзыве, когда базу восстановили из копии, а машина помнит.
    const isRevoked =
      answered.status === 'refused' &&
      answered.reason === LinkRefusal.DeviceRevoked;
    if (isRevoked) await this.revokeDevice.execute(accountId, device.id);
    return answered;
  }
}
