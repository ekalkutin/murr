import { z } from 'zod';

import { MachineUpdateStatus } from '../update.ts';

import { runtimeSchema } from './runtime.dto.ts';

export const MachineStatus = {
  Online: 'online',
  Offline: 'offline',
} as const;
export type MachineStatus = (typeof MachineStatus)[keyof typeof MachineStatus];

export const machineSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** Ed25519 key, SPKI DER in Base64. A device checks it on a direct link. */
  publicKey: z.base64(),
  status: z.enum(MachineStatus),
  /** Accurate to one ping, `null` until the first connection. */
  lastSeenAt: z.iso.datetime().nullable(),
  /** Version of Murr on the machine, `null` until the first connection. */
  version: z.string().nullable(),
  updateStatus: z.enum(MachineUpdateStatus).nullable(),
  /** Empty until the daemon checks them for the first time. */
  runtimes: z.array(runtimeSchema),
});
export type MachineDto = z.infer<typeof machineSchema>;
