import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';

import {
  AgentsApi,
  agentSchema,
  createAgentSchema,
  updateAgentSchema,
  type AgentDto,
  type CreateAgentDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';

import { CurrentAccountId } from '../../../../shared/http/index.js';
import type { AccountId } from '../../../../shared/kernel/index.js';
import {
  CreateAgentUseCase,
  DeleteAgentUseCase,
  GetAvatarImageUseCase,
  ListAgentsUseCase,
  UpdateAgentUseCase,
} from '../../application/use-cases/index.js';
import { AgentId, AvatarImageId } from '../../domain/value-objects/index.js';

@Controller()
export class AgentsController {
  constructor(
    private readonly createAgentUseCase: CreateAgentUseCase,
    private readonly updateAgentUseCase: UpdateAgentUseCase,
    private readonly deleteAgentUseCase: DeleteAgentUseCase,
    private readonly listAgentsUseCase: ListAgentsUseCase,
    private readonly getAvatarImageUseCase: GetAvatarImageUseCase,
  ) {}

  @Get(AgentsApi.List)
  public async list(
    @CurrentAccountId() accountId: AccountId,
  ): Promise<AgentDto[]> {
    return this.listAgentsUseCase.execute(accountId);
  }

  @Post(AgentsApi.Create)
  public async create(
    @CurrentAccountId() accountId: AccountId,
    @Body({ schema: createAgentSchema }) dto: CreateAgentDto,
  ): Promise<AgentDto> {
    return this.createAgentUseCase.execute(accountId, dto);
  }

  @Put(AgentsApi.Update)
  public async update(
    @CurrentAccountId() accountId: AccountId,
    @Param('agentId', { schema: agentSchema.shape.id }) agentId: string,
    @Body({ schema: updateAgentSchema }) dto: UpdateAgentDto,
  ): Promise<AgentDto> {
    return this.updateAgentUseCase.execute(
      accountId,
      new AgentId(agentId),
      dto,
    );
  }

  @Delete(AgentsApi.Delete)
  @HttpCode(HttpStatus.NO_CONTENT)
  public async delete(
    @CurrentAccountId() accountId: AccountId,
    @Param('agentId', { schema: agentSchema.shape.id }) agentId: string,
  ): Promise<void> {
    await this.deleteAgentUseCase.execute(accountId, new AgentId(agentId));
  }

  /** Картинка под этим `id` не меняется, новая получает свой. */
  @Get(AgentsApi.AvatarImage)
  public async avatarImage(
    @CurrentAccountId() accountId: AccountId,
    @Param('imageId', { schema: z.uuid() }) imageId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { bytes, mimeType } = await this.getAvatarImageUseCase.execute(
      accountId,
      new AvatarImageId(imageId),
    );

    // `@Header()` разрешил бы кэшировать и ответ с ошибкой.
    response.set({
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(bytes, { type: mimeType });
  }
}
