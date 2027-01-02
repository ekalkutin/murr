import { z } from 'zod';

import { runSchema } from './run.dto.ts';

export const chatSchema = z.object({
  id: z.uuid(),
  agentId: z.uuid(),
  title: z.string(),
  latestRun: runSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ChatDto = z.infer<typeof chatSchema>;
