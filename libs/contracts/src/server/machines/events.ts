import { z } from 'zod';

export const ServerEvent = {
  Challenge: 'challenge',
  Authenticated: 'authenticated',
  Pong: 'pong',
} as const;

export const serverEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal(ServerEvent.Challenge),
    data: z.object({ nonce: z.string().min(1) }),
  }),
  z.object({ event: z.literal(ServerEvent.Authenticated) }),
  z.object({ event: z.literal(ServerEvent.Pong) }),
]);
export type ServerEventDto = z.infer<typeof serverEventSchema>;

export const DaemonEvent = {
  Authenticate: 'authenticate',
  Ping: 'ping',
  /** Unpairs the authenticated machine, the server answers by closing. */
  Unpair: 'unpair',
} as const;

export const authenticateMachineSchema = z.object({
  machineId: z.uuid(),
  signature: z.base64(),
});

export const daemonEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal(DaemonEvent.Authenticate),
    data: authenticateMachineSchema,
  }),
  z.object({ event: z.literal(DaemonEvent.Ping) }),
  z.object({ event: z.literal(DaemonEvent.Unpair) }),
]);
export type DaemonEventDto = z.infer<typeof daemonEventSchema>;

export const MachineCloseCode = {
  /** The server does not know this machine or its key. */
  Unpaired: 4001,
} as const;
