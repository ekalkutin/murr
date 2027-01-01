import { z } from 'zod';

export const pairedMachineSchema = z.object({
  machineId: z.uuid(),
});
export type PairedMachineDto = z.infer<typeof pairedMachineSchema>;
