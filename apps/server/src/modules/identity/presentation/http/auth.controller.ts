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

import { SessionCookie } from './session-cookie.js';

@Controller()
export class AuthController {
  constructor(
    private readonly signUpUseCase: SignUpUseCase,
    private readonly signInUseCase: SignInUseCase,
    private readonly getCurrentAccountUseCase: GetCurrentAccountUseCase,
    private readonly sessionCookie: SessionCookie,
  ) {}

  @Public()
  @Post(IdentityApi.SignUp)
  public async signUp(
    @Body({ schema: signUpSchema }) dto: SignUpDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountDto> {
    const account = await this.signUpUseCase.execute(dto);
    await this.sessionCookie.set(response, account.id);

    return account;
  }

  @Public()
  @Post(IdentityApi.SignIn)
  @HttpCode(HttpStatus.OK)
  public async signIn(
    @Body({ schema: signInSchema }) dto: SignInDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountDto> {
    const account = await this.signInUseCase.execute(dto);
    await this.sessionCookie.set(response, account.id);

    return account;
  }

  @Public()
  @Post(IdentityApi.SignOut)
  @HttpCode(HttpStatus.NO_CONTENT)
  public signOut(@Res({ passthrough: true }) response: Response): void {
    this.sessionCookie.clear(response);
  }

  @Get(IdentityApi.Me)
  public async me(@CurrentAccountId() id: AccountId): Promise<AccountDto> {
    return this.getCurrentAccountUseCase.execute(id);
  }
}
