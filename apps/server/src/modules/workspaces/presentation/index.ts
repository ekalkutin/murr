import type { Type } from '@nestjs/common';

import { WorkspacesController } from './http/workspaces.controller.js';

export const PRESENTATION_CONTROLLERS: Type[] = [WorkspacesController];
