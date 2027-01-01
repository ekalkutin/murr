import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';

import {
  MachinesApi,
  machineSchema,
  pairMachineSchema,
  type CreatedPairingCodeDto,
  type MachineDto,
  type PairedMachineDto,
  type PairMachineDto,
} from '@murr/contracts/server/machines';

import { CurrentAccountId, Public } from '../../../../shared/http/index.js';
import type { AccountId } from '../../../../shared/kernel/index.js';
import {
  CreatePairingCodeUseCase,
  ListMachinesUseCase,
  PairMachineUseCase,
  UnpairMachineUseCase,
} from '../../application/use-cases/index.js';
import { MachineId } from '../../domain/value-objects/index.js';

@Controller()
export class MachinesController {
  constructor(
    private readonly createPairingCodeUseCase: CreatePairingCodeUseCase,
    private readonly pairMachineUseCase: PairMachineUseCase,
    private readonly listMachinesUseCase: ListMachinesUseCase,
    private readonly unpairMachineUseCase: UnpairMachineUseCase,
  ) {}

  @Get(MachinesApi.List)
  public async list(
    @CurrentAccountId() accountId: AccountId,
  ): Promise<MachineDto[]> {
    return this.listMachinesUseCase.execute(accountId);
  }

  @Post(MachinesApi.CreatePairingCode)
  public async createPairingCode(
    @CurrentAccountId() accountId: AccountId,
  ): Promise<CreatedPairingCodeDto> {
    return this.createPairingCodeUseCase.execute(accountId);
  }

  /** Запрос шлёт daemon: вместо сессии у него код привязки. */
  @Public()
  @Post(MachinesApi.Pair)
  public async pair(
    @Body({ schema: pairMachineSchema }) dto: PairMachineDto,
  ): Promise<PairedMachineDto> {
    return this.pairMachineUseCase.execute(dto);
  }

  @Delete(MachinesApi.Unpair)
  @HttpCode(HttpStatus.NO_CONTENT)
  public async unpair(
    @CurrentAccountId() accountId: AccountId,
    @Param('machineId', { schema: machineSchema.shape.id }) machineId: string,
  ): Promise<void> {
    await this.unpairMachineUseCase.execute(
      accountId,
      new MachineId(machineId),
    );
  }
}
