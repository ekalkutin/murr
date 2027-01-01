import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';

import {
  createPairingCodeSchema,
  listMachinesSchema,
  MachinesApi,
  pairMachineSchema,
  type CreatedPairingCodeDto,
  type CreatePairingCodeDto,
  type ListMachinesDto,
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
    @Query({ schema: listMachinesSchema }) dto: ListMachinesDto,
  ): Promise<MachineDto[]> {
    return this.listMachinesUseCase.execute(accountId, dto);
  }

  @Post(MachinesApi.CreatePairingCode)
  public async createPairingCode(
    @CurrentAccountId() accountId: AccountId,
    @Body({ schema: createPairingCodeSchema }) dto: CreatePairingCodeDto,
  ): Promise<CreatedPairingCodeDto> {
    return this.createPairingCodeUseCase.execute(accountId, dto);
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
    @Param('machineId') machineId: string,
  ): Promise<void> {
    await this.unpairMachineUseCase.execute(
      accountId,
      new MachineId(machineId),
    );
  }
}
