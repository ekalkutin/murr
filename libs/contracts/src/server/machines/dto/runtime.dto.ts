import { z } from 'zod';

import { RuntimeKind, RuntimeStatus, RuntimeUpdateStatus } from '../runtime.ts';

/** What the daemon knows about a runtime, the server gives it an id. */
export const reportedRuntimeSchema = z.object({
  kind: z.enum(RuntimeKind),
  status: z.enum(RuntimeStatus),
  version: z.string().max(50).nullable(),
  /** Set only when it is newer than the installed one. */
  availableVersion: z.string().max(50).nullable(),
  updateStatus: z.enum(RuntimeUpdateStatus).nullable(),
});
export type ReportedRuntimeDto = z.infer<typeof reportedRuntimeSchema>;

export const runtimeSchema = reportedRuntimeSchema.extend({ id: z.uuid() });
export type RuntimeDto = z.infer<typeof runtimeSchema>;
