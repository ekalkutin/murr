import { z } from 'zod';

export const createPairingCodeSchema = z.object({
  workspaceId: z.uuid(),
});
export type CreatePairingCodeDto = z.infer<typeof createPairingCodeSchema>;
