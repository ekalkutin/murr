import {
  Catch,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

import type { ApiErrorDto } from '@murr/contracts/server/errors';

import { BaseException, ExceptionKind } from '../../kernel/index.js';
import { ValidationFailed } from '../exceptions/index.js';

const statusByKind: Record<ExceptionKind, HttpStatus> = {
  [ExceptionKind.InvalidInput]: HttpStatus.BAD_REQUEST,
  [ExceptionKind.Unauthenticated]: HttpStatus.UNAUTHORIZED,
  [ExceptionKind.Forbidden]: HttpStatus.FORBIDDEN,
  [ExceptionKind.NotFound]: HttpStatus.NOT_FOUND,
  [ExceptionKind.Conflict]: HttpStatus.CONFLICT,
  [ExceptionKind.RuleViolated]: HttpStatus.UNPROCESSABLE_ENTITY,
  [ExceptionKind.TooManyRequests]: HttpStatus.TOO_MANY_REQUESTS,
  [ExceptionKind.Unavailable]: HttpStatus.SERVICE_UNAVAILABLE,
};

@Catch(BaseException)
export class KernelExceptionFilter implements ExceptionFilter<BaseException> {
  readonly #logger = new Logger(KernelExceptionFilter.name);

  public catch(exception: BaseException, host: ArgumentsHost): void {
    const { kind, code, message, params } = exception;
    const status = statusByKind[kind];
    const isServerFault = status >= HttpStatus.INTERNAL_SERVER_ERROR;
    if (isServerFault) this.#logger.error(exception);

    const body: ApiErrorDto & { statusCode: number; message: string } = {
      statusCode: status,
      code,
      message: isServerFault ? 'Something went wrong' : message,
      params: isServerFault ? undefined : params,
      fields:
        exception instanceof ValidationFailed ? exception.fields : undefined,
    };
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}
