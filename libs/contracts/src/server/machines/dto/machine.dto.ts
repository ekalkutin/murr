import { z } from 'zod';

export const MachineStatus = {
  Online: 'online',
  Offline: 'offline',
} as const;
export type MachineStatus = (typeof MachineStatus)[keyof typeof MachineStatus];

export const machineSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  status: z.enum(MachineStatus),
  /** Accurate to one ping, `null` until the first connection. */
  lastSeenAt: z.iso.datetime().nullable(),
});
export type MachineDto = z.infer<typeof machineSchema>;
