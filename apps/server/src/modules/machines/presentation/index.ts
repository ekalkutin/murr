import type { Provider, Type } from '@nestjs/common';

import { MachinesController } from './http/machines.controller.js';
import { MachinesGateway } from './ws/machines.gateway.js';

export const PRESENTATION_CONTROLLERS: Type[] = [MachinesController];

export const PRESENTATION_PROVIDERS: Provider[] = [MachinesGateway];
