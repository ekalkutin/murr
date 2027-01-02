import {
  AgentsErrorCode,
  type AgentsValidation,
} from '@murr/contracts/server/agents';
import {
  IdentityErrorCode,
  type IdentityValidation,
} from '@murr/contracts/server/identity';
import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { apiErrorOf, errorKind, type ErrorKind } from '../api';

/** Answers to the pairing request, which only the daemon sends. */
type DaemonErrorCode =
  | typeof MachinesErrorCode.PairingCodeInvalid
  | typeof MachinesErrorCode.MachineKeyInvalid
  | typeof MachinesErrorCode.MachineOfAnotherAccount
  | typeof MachinesErrorCode.MachineNotRestorable;

export type ServerErrorCode =
  | IdentityErrorCode
  | Exclude<MachinesErrorCode, DaemonErrorCode>
  | AgentsErrorCode;

const keyByCode = {
  [IdentityErrorCode.Unauthenticated]: 'identity.unauthenticated',
  [IdentityErrorCode.SessionEnded]: 'identity.sessionEnded',
  [IdentityErrorCode.InvalidCredentials]: 'identity.invalidCredentials',
  [IdentityErrorCode.EmailAlreadyTaken]: 'identity.emailAlreadyTaken',
  [IdentityErrorCode.TooManyAttempts]: 'identity.tooManyAttempts',
  [IdentityErrorCode.NewDeviceNotFound]: 'identity.newDeviceNotFound',
  [MachinesErrorCode.MachineNotFound]: 'machines.machineNotFound',
  [MachinesErrorCode.MachineOffline]: 'machines.machineOffline',
  [AgentsErrorCode.AgentNotFound]: 'agents.agentNotFound',
  [AgentsErrorCode.AgentNameTaken]: 'agents.nameTaken',
  [AgentsErrorCode.RuntimeNotFound]: 'agents.runtimeNotFound',
  [AgentsErrorCode.AvatarImageInvalid]: 'agents.avatarImageInvalid',
  [AgentsErrorCode.AvatarImageNotFound]: 'agents.avatarImageNotFound',
} as const satisfies Record<ServerErrorCode, string>;

export type ErrorKey =
  | IdentityValidation
  | AgentsValidation
  | (typeof keyByCode)[ServerErrorCode]
  | `common.${ErrorKind | 'invalidValue'}`;

export const isKnownCode = (code: string): code is ServerErrorCode =>
  Object.hasOwn(keyByCode, code);

export const errorKey = (error: unknown): ErrorKey => {
  const code = apiErrorOf(error)?.code;
  return code && isKnownCode(code)
    ? keyByCode[code]
    : `common.${errorKind(error)}`;
};
