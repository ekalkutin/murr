import { Module } from '@nestjs/common';

import { ChatsModule } from '../chats/index.js';

import { AllowedDevices } from './application/allowed-devices.js';
import { CrashGuard } from './application/crash-guard.js';
import { Links } from './application/links.js';
import { UdpPort } from './application/ports/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';

@Module({
  imports: [ChatsModule],
  providers: [AllowedDevices, CrashGuard, Links, ...INFRASTRUCTURE_PROVIDERS],
  exports: [AllowedDevices, Links, UdpPort],
})
export class LinksModule {}
