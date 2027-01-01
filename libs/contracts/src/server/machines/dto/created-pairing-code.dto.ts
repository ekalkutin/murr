import { z } from 'zod';

import { pairingCodeSchema } from '../schemas/pairing-code.schema.ts';

export const createdPairingCodeSchema = z.object({
  code: pairingCodeSchema,
  /** Not a date, because the clock of the client may be wrong. */
  expiresInMs: z.int().positive(),
});
export type CreatedPairingCodeDto = z.infer<typeof createdPairingCodeSchema>;
