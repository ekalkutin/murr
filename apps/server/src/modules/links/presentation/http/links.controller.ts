import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';

import {
  deviceIdSchema,
  linkOfferSchema,
  type LinkAnswerDto,
  type LinkOfferDto,
} from '@murr/contracts/daemon/links';
import {
  authorizeDeviceSchema,
  LinksApi,
  type AuthorizedDeviceDto,
  type AuthorizeDeviceDto,
} from '@murr/contracts/server/links';
import { machineSchema } from '@murr/contracts/server/machines';

import { CurrentAccountId } from '../../../../shared/http/index.js';
import type { AccountId } from '../../../../shared/kernel/index.js';
import { MachineId } from '../../../machines/index.js';
import {
  AuthorizeDeviceUseCase,
  OpenLinkUseCase,
  RevokeDeviceUseCase,
} from '../../application/use-cases/index.js';

@Controller()
export class LinksController {
  constructor(
    private readonly authorizeDeviceUseCase: AuthorizeDeviceUseCase,
    private readonly revokeDeviceUseCase: RevokeDeviceUseCase,
    private readonly openLinkUseCase: OpenLinkUseCase,
  ) {}

  @Post(LinksApi.AuthorizeDevice)
  @HttpCode(HttpStatus.OK)
  public async authorizeDevice(
    @CurrentAccountId() accountId: AccountId,
    @Body({ schema: authorizeDeviceSchema }) dto: AuthorizeDeviceDto,
  ): Promise<AuthorizedDeviceDto> {
    return this.authorizeDeviceUseCase.execute(accountId, dto);
  }

  @Delete(LinksApi.RevokeDevice)
  @HttpCode(HttpStatus.NO_CONTENT)
  public async revokeDevice(
    @CurrentAccountId() accountId: AccountId,
    @Param('deviceId', { schema: deviceIdSchema }) deviceId: string,
  ): Promise<void> {
    await this.revokeDeviceUseCase.execute(accountId, deviceId);
  }

  @Post(LinksApi.Open)
  @HttpCode(HttpStatus.OK)
  public async open(
    @CurrentAccountId() accountId: AccountId,
    @Param('machineId', { schema: machineSchema.shape.id }) machineId: string,
    @Body({ schema: linkOfferSchema }) offer: LinkOfferDto,
  ): Promise<LinkAnswerDto> {
    return this.openLinkUseCase.execute(
      accountId,
      new MachineId(machineId),
      offer,
    );
  }
}
