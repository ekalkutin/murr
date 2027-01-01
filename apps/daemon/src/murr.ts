#!/usr/bin/env node
import { CommandFactory } from 'nest-commander';

import { AppModule } from './app.module.js';
import { CliLogger, reportError } from './cli/index.js';

const app = await CommandFactory.createWithoutRunning(AppModule, {
  cliName: 'murr',
  // Подставляет сборка, см. rolldown.config.ts.
  version: process.env.MURR_VERSION,
  logger: new CliLogger({ logLevels: ['error', 'warn'] }),
  serviceErrorHandler: reportError,
});
// Только теперь, чтобы не показывать сообщения о запуске самого Nest.
app.useLogger(new CliLogger({ logLevels: ['error', 'warn', 'log'] }));

await CommandFactory.runApplication(app);
await app.close();
