import {
  Catch,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { WebSocket } from 'ws';

/** После непредвиденной ошибки daemon подключится заново сам. */
@Catch()
export class CloseOnErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(CloseOnErrorFilter.name);

  public catch(exception: unknown, host: ArgumentsHost): void {
    this.logger.error(exception);
    host.switchToWs().getClient<WebSocket>().close();
  }
}
