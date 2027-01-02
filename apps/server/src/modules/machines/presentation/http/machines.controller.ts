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
  restoreMachineSchema,
  runtimeSchema,
  type CreatedPairingCodeDto,
  type MachineDto,
  type PairedMachineDto,
  type PairMachineDto,
  type RestoredMachineDto,
  type RestoreMachineDto,
} from '@murr/contracts/server/machines';

import { CurrentAccountId, Public } from '../../../../shared/http/index.js';
import { RuntimeId, type AccountId } from '../../../../shared/kernel/index.js';
import {
  CancelRuntimeUpdateUseCase,
  CreatePairingCodeUseCase,
  ListMachinesUseCase,
  PairMachineUseCase,
  RestoreMachineUseCase,
  UnpairMachineUseCase,
  UpdateRuntimeUseCase,
} from '../../application/use-cases/index.js';
import { MachineId } from '../../domain/value-objects/index.js';

@Controller()
export class MachinesController {
  constructor(
    private readonly createPairingCodeUseCase: CreatePairingCodeUseCase,
    private readonly pairMachineUseCase: PairMachineUseCase,
    private readonly restoreMachineUseCase: RestoreMachineUseCase,
    private readonly listMachinesUseCase: ListMachinesUseCase,
    private readonly unpairMachineUseCase: UnpairMachineUseCase,
    private readonly updateRuntimeUseCase: UpdateRuntimeUseCase,
    private readonly cancelRuntimeUpdateUseCase: CancelRuntimeUpdateUseCase,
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

  /** Запрос тоже шлёт daemon, а кто он, подтверждает подпись его ключом. */
  @Public()
  @Post(MachinesApi.Restore)
  public async restore(
    @Body({ schema: restoreMachineSchema }) dto: RestoreMachineDto,
  ): Promise<RestoredMachineDto> {
    return this.restoreMachineUseCase.execute(dto);
  }

  @Post(MachinesApi.UpdateRuntime)
  @HttpCode(HttpStatus.ACCEPTED)
  public async updateRuntime(
    @CurrentAccountId() accountId: AccountId,
    @Param('runtimeId', { schema: runtimeSchema.shape.id }) runtimeId: string,
  ): Promise<void> {
    await this.updateRuntimeUseCase.execute(
      accountId,
      new RuntimeId(runtimeId),
    );
  }

  @Delete(MachinesApi.CancelRuntimeUpdate)
  @HttpCode(HttpStatus.ACCEPTED)
  public async cancelRuntimeUpdate(
    @CurrentAccountId() accountId: AccountId,
    @Param('runtimeId', { schema: runtimeSchema.shape.id }) runtimeId: string,
  ): Promise<void> {
    await this.cancelRuntimeUpdateUseCase.execute(
      accountId,
      new RuntimeId(runtimeId),
    );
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
