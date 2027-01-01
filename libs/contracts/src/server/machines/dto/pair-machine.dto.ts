import { z } from 'zod';

import { pairingCodeSchema } from '../schemas/pairing-code.schema.ts';

export const pairMachineSchema = z.object({
  code: pairingCodeSchema,
  name: z.string().trim().min(1).max(100),
  /** Ed25519 key, SPKI DER in Base64. */
  publicKey: z.base64(),
});
export type PairMachineDto = z.infer<typeof pairMachineSchema>;
