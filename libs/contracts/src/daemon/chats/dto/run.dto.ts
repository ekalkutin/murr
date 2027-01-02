import { z } from 'zod';

export const RunStatus = {
  Running: 'running',
  /** For an answer to an approval or to questions. */
  Waiting: 'waiting',
  Completed: 'completed',
  Failed: 'failed',
  Cancelled: 'cancelled',
  /** The daemon stopped during the run. */
  Interrupted: 'interrupted',
} as const;
export type RunStatus = (typeof RunStatus)[keyof typeof RunStatus];

/** A failure that is not an error: clients explain it in their own words. */
export const RunFailureCode = {
  /**
   * The user made the agent ask for permissions, and it could not start doing so
   * halfway. The work can be continued.
   */
  PermissionsTightened: 'permissions-tightened',
} as const;
export type RunFailureCode =
  (typeof RunFailureCode)[keyof typeof RunFailureCode];

const baseRunSchema = z.object({
  id: z.uuid(),
  chatId: z.uuid(),
  /** Where the run starts among the items of the chat. It may have no items. */
  position: z.int().nonnegative(),
  startedAt: z.iso.datetime(),
  /**
   * `null` while the agent works. After a crash of the daemon it is the time when
   * the daemon started again.
   */
  endedAt: z.iso.datetime().nullable(),
});

export const runSchema = z.discriminatedUnion('status', [
  baseRunSchema.extend({
    status: z.enum(RunStatus).exclude(['Failed']),
  }),
  baseRunSchema.extend({
    status: z.literal(RunStatus.Failed),
    /** In the words of the runtime, `null` if it gave no reason. */
    failureReason: z.string().nullable(),
    failureCode: z.enum(RunFailureCode).optional(),
  }),
]);
export type RunDto = z.infer<typeof runSchema>;
