#!/usr/bin/env node
import { CommandFactory } from 'nest-commander';

import { AppModule } from './app.module.js';
import { reportError } from './cli/index.js';

const app = await CommandFactory.createWithoutRunning(AppModule, {
  cliName: 'murr',
  logger: ['error', 'warn'],
  serviceErrorHandler: reportError,
});
// Только теперь, чтобы не показывать сообщения о запуске самого Nest.
app.useLogger(['error', 'warn', 'log']);

await CommandFactory.runApplication(app);
await app.close();
