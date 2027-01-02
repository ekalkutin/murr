import { z } from 'zod';

export const RunStatus = {
  Running: 'running',
  /** For an answer to an approval. */
  Waiting: 'waiting',
  Completed: 'completed',
  Failed: 'failed',
  Cancelled: 'cancelled',
  /** The daemon stopped during the run. It resumes only when asked to. */
  Interrupted: 'interrupted',
} as const;
export type RunStatus = (typeof RunStatus)[keyof typeof RunStatus];

export const runSchema = z.object({
  id: z.uuid(),
  status: z.enum(RunStatus),
  /** Why the run failed, in the words of the runtime. */
  failureReason: z.string().nullable(),
});
export type RunDto = z.infer<typeof runSchema>;
