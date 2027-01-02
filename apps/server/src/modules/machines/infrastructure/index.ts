import type { Provider } from '@nestjs/common';

import {
  MachineConnections,
  MachineRepository,
  PairingCodeRepository,
  RuntimeRepository,
} from '../application/ports/index.js';

import { MachineConnectionsImpl } from './adapters/machine-connections.impl.js';
import { MachineRepositoryImpl } from './persistence/repositories/machine-repository.impl.js';
import { PairingCodeRepositoryImpl } from './persistence/repositories/pairing-code-repository.impl.js';
import { RuntimeRepositoryImpl } from './persistence/repositories/runtime-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: MachineConnections, useClass: MachineConnectionsImpl },
  { provide: MachineRepository, useClass: MachineRepositoryImpl },
  { provide: PairingCodeRepository, useClass: PairingCodeRepositoryImpl },
  { provide: RuntimeRepository, useClass: RuntimeRepositoryImpl },
];
