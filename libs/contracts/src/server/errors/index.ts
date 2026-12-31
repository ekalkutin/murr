import { z } from 'zod';

export const CommonErrorCode = {
  ValidationFailed: 'VALIDATION_FAILED',
} as const;
export type CommonErrorCode =
  (typeof CommonErrorCode)[keyof typeof CommonErrorCode];

export const apiErrorSchema = z.object({
  code: z.string(),
  /** Values for the error text, such as `{ limit: 5 }`. */
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  /** Field path, such as `address.city`, to the key of its error text. */
  fields: z.record(z.string(), z.string()).optional(),
});
export type ApiErrorDto = z.infer<typeof apiErrorSchema>;
