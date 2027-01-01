import type { Provider } from '@nestjs/common';

import { PairCommand } from './pair.command.js';
import {
  InstallServiceCommand,
  ServiceCommand,
  UninstallServiceCommand,
} from './service.command.js';
import { StartCommand } from './start.command.js';

export const COMMANDS: Provider[] = [
  PairCommand,
  StartCommand,
  ServiceCommand,
  InstallServiceCommand,
  UninstallServiceCommand,
];
