import { z } from 'zod';

import { deviceIdSchema } from '../../daemon/links/index.ts';

export const authorizeDeviceSchema = z.object({
  /** ECDSA P-256 key, SPKI DER in Base64. */
  publicKey: z.base64().max(200),
});
export type AuthorizeDeviceDto = z.infer<typeof authorizeDeviceSchema>;

export const authorizedDeviceSchema = z.object({ deviceId: deviceIdSchema });
export type AuthorizedDeviceDto = z.infer<typeof authorizedDeviceSchema>;
