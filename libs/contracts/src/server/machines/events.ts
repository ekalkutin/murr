import { z } from 'zod';

import {
  deviceIdSchema,
  linkAnswerSchema,
  linkOfferSchema,
} from '../../daemon/links/index.ts';

import { machineAgentListSchema } from './dto/machine-agent.dto.ts';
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
  /** Answers `DaemonEvent.OfferAgents`, comes after the new list of agents. */
  AgentsSettled: 'agents-settled',
  /** Ignored once the update has started. */
  CancelRuntimeUpdate: 'cancel-runtime-update',
  /** Comes after `authenticated` and after every change of the devices. */
  Devices: 'devices',
  /** A device wants a direct link, answered with `DaemonEvent.AnswerLink`. */
  OpenLink: 'open-link',
} as const;

export const machineAgentsSchema = z.object({
  /**
   * All agents that run on this machine. Replaces the previous list. Without those
   * that only a newer daemon can run.
   */
  agents: machineAgentListSchema,
  /**
   * Agents the user has deleted. Repeated until the machine confirms that their
   * chats and folders are gone. An agent missing from `agents` is not deleted: it
   * may have moved to another machine.
   */
  deletedAgentIds: z.array(z.uuid()),
  /** Whose machine it is. */
  accountId: z.uuid(),
  /**
   * Folders added to any agent of the account, also to deleted ones and to those
   * on other machines. The machine never deletes them together with an agent.
   */
  projectFolders: z.array(z.string()),
});
export type MachineAgentsDto = z.infer<typeof machineAgentsSchema>;

/**
 * Offered agents the server has decided about: it either took them back or never
 * will. The machine offers the others again when it gets the next list.
 */
export const agentsSettledSchema = z.object({ agentIds: z.array(z.uuid()) });

export const machineDevicesSchema = z.object({
  /** Keys of all devices that may connect. Replaces the previous list. */
  publicKeys: z.array(z.base64()),
  /**
   * The machine never accepts them again, even if a server restored from a copy
   * names them in `publicKeys`.
   */
  revokedDeviceIds: z.array(deviceIdSchema),
});
export type MachineDevicesDto = z.infer<typeof machineDevicesSchema>;

export const openLinkSchema = z.object({
  requestId: z.uuid(),
  offer: linkOfferSchema,
});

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
  z.object({
    event: z.literal(ServerEvent.AgentsSettled),
    data: agentsSettledSchema,
  }),
  z.object({
    event: z.literal(ServerEvent.CancelRuntimeUpdate),
    data: z.object({ kind: z.enum(RuntimeKind) }),
  }),
  z.object({
    event: z.literal(ServerEvent.Devices),
    data: machineDevicesSchema,
  }),
  z.object({ event: z.literal(ServerEvent.OpenLink), data: openLinkSchema }),
]);
export type ServerEventDto = z.infer<typeof serverEventSchema>;

export const DaemonEvent = {
  Authenticate: 'authenticate',
  Ping: 'ping',
  ReportUpdate: 'report-update',
  ReportRuntimes: 'report-runtimes',
  /**
   * The chats of this agent are gone from the machine, and so is its folder unless
   * a project lies inside.
   */
  ConfirmAgentDeleted: 'confirm-agent-deleted',
  /**
   * Agents that used to run here and are in neither list of the server. It may have
   * lost them with a part of its database, then it takes them back with their ids.
   */
  OfferAgents: 'offer-agents',
  AnswerLink: 'answer-link',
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

export const offerAgentsSchema = z.object({
  /** Whose agents they are. */
  accountId: z.uuid(),
  agents: machineAgentListSchema,
});
export type OfferAgentsDto = z.infer<typeof offerAgentsSchema>;

export const answerLinkSchema = z.object({
  requestId: z.uuid(),
  answer: linkAnswerSchema,
});
export type AnswerLinkDto = z.infer<typeof answerLinkSchema>;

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
  z.object({
    event: z.literal(DaemonEvent.OfferAgents),
    data: offerAgentsSchema,
  }),
  z.object({
    event: z.literal(DaemonEvent.AnswerLink),
    data: answerLinkSchema,
  }),
  z.object({ event: z.literal(DaemonEvent.Unpair) }),
]);
export type DaemonEventDto = z.infer<typeof daemonEventSchema>;

export const MachineCloseCode = {
  /**
   * The user has unpaired this machine, comes with `MACHINE_UNPAIRED_REASON`. The
   * machine deletes its chats. Older servers also send the code, but without the
   * reason, to machines they do not know.
   */
  Unpaired: 4001,
  /** Another connection with the same key took over. */
  ConnectedElsewhere: 4002,
  /** The daemon speaks another protocol version. */
  UnsupportedProtocol: 4003,
  /**
   * The server does not know this machine or its key, for example because its
   * database was restored from a backup. The machine keeps everything and tries
   * again. Older daemons take it for a lost connection.
   */
  Unknown: 4004,
} as const;

export const MACHINE_UNPAIRED_REASON = 'unpaired';
