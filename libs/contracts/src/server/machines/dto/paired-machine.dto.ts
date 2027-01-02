import { z } from 'zod';

export const pairedMachineSchema = z.object({
  machineId: z.uuid(),
  /** Older servers do not send it. */
  accountId: z.uuid().optional(),
});
export type PairedMachineDto = z.infer<typeof pairedMachineSchema>;
