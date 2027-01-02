import type { Provider, Type } from '@nestjs/common';

import { LinksController } from './http/links.controller.js';
import { MachineDevicesListener } from './machine-devices.listener.js';

export const PRESENTATION_CONTROLLERS: Type[] = [LinksController];

export const PRESENTATION_PROVIDERS: Provider[] = [MachineDevicesListener];
