import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import {
  IdentityApi,
  signInSchema,
  signUpSchema,
  type AccountDto,
  type SignInDto,
  type SignUpDto,
} from '@murr/contracts/server/identity';

import { CurrentAccountId, Public } from '../../../../shared/http/index.js';
import type { AccountId } from '../../../../shared/kernel/index.js';
import {
  GetCurrentAccountUseCase,
  SignInUseCase,
  SignUpUseCase,
} from '../../application/use-cases/index.js';
import type { Account } from '../../domain/entities/index.js';

import { Session } from './session.js';

const toAccountDto = ({ id, email }: Account): AccountDto => ({
  id: id.value,
  email,
});

@Controller()
export class AuthController {
  constructor(
    private readonly signUpUseCase: SignUpUseCase,
    private readonly signInUseCase: SignInUseCase,
    private readonly getCurrentAccountUseCase: GetCurrentAccountUseCase,
    private readonly session: Session,
  ) {}

  @Public()
  @Post(IdentityApi.SignUp)
  public async signUp(
    @Body({ schema: signUpSchema }) dto: SignUpDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountDto> {
    const account = await this.signUpUseCase.execute(dto);
    await this.session.start(response, account.id);

    return toAccountDto(account);
  }

  @Public()
  @Post(IdentityApi.SignIn)
  @HttpCode(HttpStatus.OK)
  public async signIn(
    @Body({ schema: signInSchema }) dto: SignInDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountDto> {
    const account = await this.signInUseCase.execute(dto);
    await this.session.start(response, account.id);

    return toAccountDto(account);
  }

  @Public()
  @Post(IdentityApi.SignOut)
  @HttpCode(HttpStatus.NO_CONTENT)
  public signOut(@Res({ passthrough: true }) response: Response): void {
    this.session.end(response);
  }

  @Get(IdentityApi.Me)
  public async me(@CurrentAccountId() id: AccountId): Promise<AccountDto> {
    return toAccountDto(await this.getCurrentAccountUseCase.execute(id));
  }
}
