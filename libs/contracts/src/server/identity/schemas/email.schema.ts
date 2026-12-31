import { z } from 'zod';

import { IdentityLimits, IdentityValidation } from '../validation.ts';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, IdentityValidation.EmailRequired)
  .max(IdentityLimits.emailMaxLength, IdentityValidation.EmailTooLong)
  .pipe(z.email(IdentityValidation.EmailInvalid));
