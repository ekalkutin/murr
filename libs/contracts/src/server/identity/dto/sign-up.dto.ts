import { z } from 'zod';

import { emailSchema } from '../schemas/email.schema.ts';
import { newPasswordSchema } from '../schemas/password.schema.ts';

export const signUpSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
});
export type SignUpDto = z.infer<typeof signUpSchema>;
