import { z } from 'zod';

import { emailSchema } from '../schemas/email.schema.ts';
import { passwordSchema } from '../schemas/password.schema.ts';

export const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});
export type SignInDto = z.infer<typeof signInSchema>;
