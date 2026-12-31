import { z } from 'zod';

export const emailMaxLength = 254;

export const loginFormSchema = z.object({
  email: z.string().trim().min(1).max(emailMaxLength).pipe(z.email()),
  password: z.string().min(1),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
