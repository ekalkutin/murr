import { ConsoleLogger, type LogLevel } from '@nestjs/common';

export class CliLogger extends ConsoleLogger {
  protected override formatMessage(
    logLevel: LogLevel,
    message: unknown,
  ): string {
    return `${this.stringifyMessage(message, logLevel)}\n`;
  }
}
