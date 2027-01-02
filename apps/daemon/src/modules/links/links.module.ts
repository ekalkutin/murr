import { Module } from '@nestjs/common';

import { ChatsModule } from '../chats/index.js';

import { AllowedDevices } from './application/allowed-devices.js';
import { Links } from './application/links.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';

@Module({
  imports: [ChatsModule],
  providers: [AllowedDevices, Links, ...INFRASTRUCTURE_PROVIDERS],
  exports: [AllowedDevices, Links],
})
export class LinksModule {}
