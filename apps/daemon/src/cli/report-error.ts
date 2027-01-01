import { Logger } from '@nestjs/common';

import { DaemonException } from '../shared/daemon.exception.js';

export const reportError = (error: Error): void => {
  process.exitCode = 1;

  if (error instanceof DaemonException)
    process.stderr.write(`${error.message}\n`);
  else new Logger('Daemon').error(error);
};
