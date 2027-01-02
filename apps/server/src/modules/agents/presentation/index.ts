import type { Provider, Type } from '@nestjs/common';

import { AgentsController } from './http/agents.controller.js';
import { MachineAgentsListener } from './machine-agents.listener.js';

export const PRESENTATION_CONTROLLERS: Type[] = [AgentsController];

export const PRESENTATION_PROVIDERS: Provider[] = [MachineAgentsListener];
