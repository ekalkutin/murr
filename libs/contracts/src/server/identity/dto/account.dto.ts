import { z } from 'zod';

export const accountSchema = z.object({
  id: z.uuid(),
  email: z.email(),
});
export type AccountDto = z.infer<typeof accountSchema>;
