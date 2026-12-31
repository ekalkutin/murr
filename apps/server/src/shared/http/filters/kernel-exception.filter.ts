import {
  Catch,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

import { BaseException } from '../../kernel/index.js';
import { ValidationFailed } from '../exceptions/index.js';

@Catch(BaseException)
export class KernelExceptionFilter implements ExceptionFilter<BaseException> {
  readonly #logger = new Logger(KernelExceptionFilter.name);

  public catch(exception: BaseException, host: ArgumentsHost): void {
    const { status, code, message } = exception;
    const isServerFault = status >= HttpStatus.INTERNAL_SERVER_ERROR;
    if (isServerFault) this.#logger.error(exception);

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({
        statusCode: status,
        code,
        message: isServerFault ? 'Something went wrong' : message,
        fields:
          exception instanceof ValidationFailed ? exception.fields : undefined,
      });
  }
}
