import type { NewDeviceDto } from '@murr/contracts/server/identity';

import type { Session } from '../../domain/entities/index.js';

export function toNewDeviceDto(session: Session): NewDeviceDto {
  return {
    sessionId: session.id.value,
    browser: session.client.browser,
    system: session.client.system,
    signedInAt: session.createdAt.toISOString(),
  };
}
