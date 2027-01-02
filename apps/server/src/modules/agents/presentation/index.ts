import type { Type } from '@nestjs/common';

import { AgentsController } from './http/agents.controller.js';

export const PRESENTATION_CONTROLLERS: Type[] = [AgentsController];
