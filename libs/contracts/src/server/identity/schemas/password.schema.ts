import { z } from 'zod';

import { IdentityLimits, IdentityValidation } from '../validation.ts';

export const passwordSchema = z
  .string()
  .min(1, IdentityValidation.PasswordRequired)
  .max(IdentityLimits.passwordMaxLength, IdentityValidation.PasswordTooLong);

export const newPasswordSchema = passwordSchema.min(
  IdentityLimits.passwordMinLength,
  IdentityValidation.PasswordTooShort,
);
