import { z } from 'zod';

import { AgentsLimits, AgentsValidation } from '../validation.ts';

// Without spaces and punctuation it is clear where `@name` ends in a message.
const namePattern = /^[\p{L}\p{M}\p{N}]+(?:[-_][\p{L}\p{M}\p{N}]+)*$/u;

export const agentNameSchema = z
  .string()
  .trim()
  .normalize('NFC')
  .min(1, AgentsValidation.NameRequired)
  .max(AgentsLimits.nameMaxLength, AgentsValidation.NameTooLong)
  .regex(namePattern, AgentsValidation.NameInvalid);
