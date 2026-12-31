import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

import type { ApiErrorDto } from '@murr/contracts/server/errors';

// Такие ошибки бросает Express, например на слишком большое тело запроса.
const isExpressError = (
  exception: unknown,
): exception is Error & { statusCode: number } =>
  exception instanceof Error &&
  'statusCode' in exception &&
  typeof exception.statusCode === 'number';

const statusOf = (exception: unknown): HttpStatus => {
  if (exception instanceof HttpException) return exception.getStatus();
  if (isExpressError(exception)) return exception.statusCode;
  return HttpStatus.INTERNAL_SERVER_ERROR;
};

/** Приводит к формату API ошибки Nest, Express и все непредвиденные. */
@Catch()
export class FallbackExceptionFilter implements ExceptionFilter {
  readonly #logger = new Logger(FallbackExceptionFilter.name);

  public catch(exception: unknown, host: ArgumentsHost): void {
    const status = statusOf(exception);
    const isServerFault = status >= HttpStatus.INTERNAL_SERVER_ERROR;
    if (isServerFault) this.#logger.error(exception);

    const body: ApiErrorDto & { statusCode: number; message: string } = {
      statusCode: status,
      code: HttpStatus[status] ?? 'UNKNOWN_ERROR',
      message:
        !isServerFault && exception instanceof Error
          ? exception.message
          : 'Something went wrong',
    };
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}
