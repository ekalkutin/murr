import { z } from 'zod';

export const workspaceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
});
export type WorkspaceDto = z.infer<typeof workspaceSchema>;
