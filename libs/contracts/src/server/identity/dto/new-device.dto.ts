import { z } from 'zod';

export const newDeviceSchema = z.object({
  sessionId: z.uuid(),
  /** `null` if the server could not tell. */
  browser: z.string().nullable(),
  system: z.string().nullable(),
  signedInAt: z.iso.datetime(),
});
export type NewDeviceDto = z.infer<typeof newDeviceSchema>;
