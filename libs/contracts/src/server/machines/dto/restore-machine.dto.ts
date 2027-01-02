import { z } from 'zod';

import { pairMachineSchema } from './pair-machine.dto.ts';

export const restoreMachineSchema = pairMachineSchema.extend({
  machineId: z.uuid(),
  /** Whose chats the machine has, `null` if it does not know. */
  accountId: z.uuid().nullable(),
  /** `machineRestorationText()` signed with the key of the machine. */
  signature: z.base64(),
});
export type RestoreMachineDto = z.infer<typeof restoreMachineSchema>;
