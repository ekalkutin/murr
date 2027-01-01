import { z } from 'zod';

export const listMachinesSchema = z.object({
  workspaceId: z.uuid(),
});
export type ListMachinesDto = z.infer<typeof listMachinesSchema>;
