import { z } from 'zod';

import { machineAgentSchema } from './dto/machine-agent.dto.ts';
import { reportedRuntimeSchema } from './dto/runtime.dto.ts';
import { RuntimeKind } from './runtime.ts';
import { MachineUpdateStatus } from './update.ts';

export const ServerEvent = {
  Challenge: 'challenge',
  Authenticated: 'authenticated',
  Pong: 'pong',
  /** Brings the latest version, also when the runtime is not installed. */
  UpdateRuntime: 'update-runtime',
  /** Comes after `authenticated` and after every change of the agents. */
  Agents: 'agents',
} as const;

export const machineAgentsSchema = z.object({
  /** All agents that run on this machine. Replaces the previous list. */
  agents: z.array(machineAgentSchema),
  /**
   * Agents the user has deleted. Repeated until the machine confirms that their
   * chats and folders are gone. An agent missing from `agents` is not deleted: it
   * may have moved to another machine.
   */
  deletedAgentIds: z.array(z.uuid()),
});
export type MachineAgentsDto = z.infer<typeof machineAgentsSchema>;

export const serverEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal(ServerEvent.Challenge),
    data: z.object({ nonce: z.string().min(1) }),
  }),
  z.object({ event: z.literal(ServerEvent.Authenticated) }),
  z.object({ event: z.literal(ServerEvent.Pong) }),
  z.object({
    event: z.literal(ServerEvent.UpdateRuntime),
    data: z.object({ kind: z.enum(RuntimeKind) }),
  }),
  z.object({ event: z.literal(ServerEvent.Agents), data: machineAgentsSchema }),
]);
export type ServerEventDto = z.infer<typeof serverEventSchema>;

export const DaemonEvent = {
  Authenticate: 'authenticate',
  Ping: 'ping',
  ReportUpdate: 'report-update',
  ReportRuntimes: 'report-runtimes',
  /** Nothing is left of this agent on the machine. */
  ConfirmAgentDeleted: 'confirm-agent-deleted',
  /** Unpairs the authenticated machine, the server answers by closing. */
  Unpair: 'unpair',
} as const;

/**
 * Stays the same in every protocol version: a daemon the server cannot talk to
 * still reports its version and whether it is updating.
 */
export const authenticateMachineSchema = z.object({
  protocolVersion: z.int(),
  machineId: z.uuid(),
  signature: z.base64(),
  version: z.string().min(1).max(50),
  updateStatus: z.enum(MachineUpdateStatus).nullable(),
});
export type AuthenticateMachineDto = z.infer<typeof authenticateMachineSchema>;

export const reportUpdateSchema = z.object({
  status: z.enum(MachineUpdateStatus).nullable(),
});

export const reportRuntimesSchema = z.object({
  runtimes: z.array(reportedRuntimeSchema),
});

export const confirmAgentDeletedSchema = z.object({ agentId: z.uuid() });

export const daemonEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal(DaemonEvent.Authenticate),
    data: authenticateMachineSchema,
  }),
  z.object({ event: z.literal(DaemonEvent.Ping) }),
  z.object({
    event: z.literal(DaemonEvent.ReportUpdate),
    data: reportUpdateSchema,
  }),
  z.object({
    event: z.literal(DaemonEvent.ReportRuntimes),
    data: reportRuntimesSchema,
  }),
  z.object({
    event: z.literal(DaemonEvent.ConfirmAgentDeleted),
    data: confirmAgentDeletedSchema,
  }),
  z.object({ event: z.literal(DaemonEvent.Unpair) }),
]);
export type DaemonEventDto = z.infer<typeof daemonEventSchema>;

export const MachineCloseCode = {
  /** The server does not know this machine or its key. */
  Unpaired: 4001,
  /** Another connection with the same key took over. */
  ConnectedElsewhere: 4002,
  /** The daemon speaks another protocol version. */
  UnsupportedProtocol: 4003,
} as const;
