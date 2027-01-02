import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import {
  IdentityApi,
  newDeviceSchema,
  signInSchema,
  signUpSchema,
  type AccountDto,
  type NewDeviceDto,
  type SignInDto,
  type SignUpDto,
} from '@murr/contracts/server/identity';

import {
  CurrentAccountId,
  CurrentSessionId,
  Public,
} from '../../../../shared/http/index.js';
import { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import {
  ConfirmNewDeviceUseCase,
  DisownNewDeviceUseCase,
  EndAllSessionsUseCase,
  EndSessionUseCase,
  FindNewDevicesUseCase,
  GetCurrentAccountUseCase,
  SignInUseCase,
  SignUpUseCase,
} from '../../application/use-cases/index.js';
import { ClientName } from '../../domain/value-objects/index.js';

import { BrowserSession } from './browser-session.js';
import { KnownBrowserCookie } from './known-browser-cookie.js';
import { SessionCookie } from './session-cookie.js';

@Controller()
export class AuthController {
  constructor(
    private readonly signUpUseCase: SignUpUseCase,
    private readonly signInUseCase: SignInUseCase,
    private readonly getCurrentAccountUseCase: GetCurrentAccountUseCase,
    private readonly endSessionUseCase: EndSessionUseCase,
    private readonly endAllSessionsUseCase: EndAllSessionsUseCase,
    private readonly findNewDevicesUseCase: FindNewDevicesUseCase,
    private readonly confirmNewDeviceUseCase: ConfirmNewDeviceUseCase,
    private readonly disownNewDeviceUseCase: DisownNewDeviceUseCase,
    private readonly browserSession: BrowserSession,
    private readonly sessionCookie: SessionCookie,
    private readonly knownBrowser: KnownBrowserCookie,
  ) {}

  @Public()
  @Post(IdentityApi.SignUp)
  public async signUp(
    @Body({ schema: signUpSchema }) dto: SignUpDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountDto> {
    const { account, sessionId } = await this.signUpUseCase.execute(
      dto,
      clientNameOf(request),
    );
    await this.endPrevious(request);
    await this.browserSession.start(response, {
      accountId: new AccountId(account.id),
      sessionId,
    });

    return account;
  }

  @Public()
  @Post(IdentityApi.SignIn)
  @HttpCode(HttpStatus.OK)
  public async signIn(
    @Body({ schema: signInSchema }) dto: SignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccountDto> {
    const { account, sessionId } = await this.signInUseCase.execute(dto, {
      address: request.ip ?? '',
      name: clientNameOf(request),
      lastSignIn: await this.knownBrowser.read(request),
    });
    await this.endPrevious(request);
    await this.browserSession.start(response, {
      accountId: new AccountId(account.id),
      sessionId,
    });

    return account;
  }

  @Public()
  @Post(IdentityApi.SignOut)
  @HttpCode(HttpStatus.NO_CONTENT)
  public async signOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.endPrevious(request);
    this.sessionCookie.clear(response);
  }

  @Post(IdentityApi.SignOutEverywhere)
  @HttpCode(HttpStatus.NO_CONTENT)
  public async signOutEverywhere(
    @CurrentAccountId() accountId: AccountId,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.endAllSessionsUseCase.execute(accountId);
    this.sessionCookie.clear(response);
  }

  @Get(IdentityApi.Me)
  public async me(@CurrentAccountId() id: AccountId): Promise<AccountDto> {
    return this.getCurrentAccountUseCase.execute(id);
  }

  @Get(IdentityApi.NewDevices)
  public async newDevices(
    @CurrentAccountId() accountId: AccountId,
    @CurrentSessionId() sessionId: SessionId,
  ): Promise<NewDeviceDto[]> {
    return this.findNewDevicesUseCase.execute(accountId, sessionId);
  }

  @Post(IdentityApi.ConfirmNewDevice)
  @HttpCode(HttpStatus.NO_CONTENT)
  public async confirmNewDevice(
    @CurrentAccountId() accountId: AccountId,
    @CurrentSessionId() sessionId: SessionId,
    @Param('sessionId', { schema: newDeviceSchema.shape.sessionId })
    newSessionId: string,
  ): Promise<void> {
    await this.confirmNewDeviceUseCase.execute(
      accountId,
      sessionId,
      new SessionId(newSessionId),
    );
  }

  @Post(IdentityApi.DisownNewDevice)
  @HttpCode(HttpStatus.NO_CONTENT)
  public async disownNewDevice(
    @CurrentAccountId() accountId: AccountId,
    @CurrentSessionId() sessionId: SessionId,
    @Param('sessionId', { schema: newDeviceSchema.shape.sessionId })
    newSessionId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const freshSessionId = await this.disownNewDeviceUseCase.execute(
      accountId,
      sessionId,
      new SessionId(newSessionId),
    );
    await this.browserSession.start(response, {
      accountId,
      sessionId: freshSessionId,
    });
  }

  /** Иначе прежняя cookie этого браузера работала бы до конца срока. */
  private async endPrevious(request: Request): Promise<void> {
    const session = await this.browserSession.find(request);
    if (session)
      await this.endSessionUseCase.execute(
        session.accountId,
        session.sessionId,
      );
  }
}

const clientNameOf = (request: Request): ClientName =>
  ClientName.fromUserAgent(request.headers['user-agent']);
