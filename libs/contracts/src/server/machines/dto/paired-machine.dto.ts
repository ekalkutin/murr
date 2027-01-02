import { z } from 'zod';

export const pairedMachineSchema = z.object({
  machineId: z.uuid(),
  /** Older servers do not send it. */
  accountId: z.uuid().optional(),
});
export type PairedMachineDto = z.infer<typeof pairedMachineSchema>;

export const restoredMachineSchema = pairedMachineSchema.extend({
  /** The name the server has for it. */
  name: z.string(),
  /**
   * `false` if the server knows the machine, but not the code: it may be wrong, or
   * an earlier request has used it up. Then nothing changes on the server.
   */
  isCodeAccepted: z.boolean(),
});
export type RestoredMachineDto = z.infer<typeof restoredMachineSchema>;
