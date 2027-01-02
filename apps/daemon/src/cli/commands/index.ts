import type { Provider } from '@nestjs/common';

import { AskUserToolCommand } from './ask-user-tool.command.js';
import { ChatCommand } from './chat.command.js';
import { PairCommand } from './pair.command.js';
import {
  InstallServiceCommand,
  ServiceCommand,
  UninstallServiceCommand,
} from './service.command.js';
import { StartCommand } from './start.command.js';
import { UdpPortCommand } from './udp-port.command.js';
import { UpdateCommand } from './update.command.js';

export const COMMANDS: Provider[] = [
  PairCommand,
  StartCommand,
  ServiceCommand,
  InstallServiceCommand,
  UninstallServiceCommand,
  UpdateCommand,
  UdpPortCommand,
  ChatCommand,
  AskUserToolCommand,
];
